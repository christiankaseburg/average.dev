import * as THREE from 'three';
import {
  computeAllWallConnectionProfiles,
  formatWallVariantKey,
  getStructureDefinition,
  type StructureDefinitionResolver,
  type StructureSnapshot,
  type WallConnectionProfile,
} from '@average.dev/palisade-shared';
import { assetManager } from '../../assets/AssetManager';
import type { InstantiatedModelAsset, LoadedModelAsset } from '../../assets/AssetTypes';
import type { EngineEvent } from '../core/EngineActions';
import type {
  SceneContext,
  SceneLayer,
  WorldRenderState,
  WorldStateKey,
} from '../core/SceneLayer';
import {
  extractAssetInstancedParts,
  type InstancedMeshPart,
} from '../utils/threeUtils';
import {
  createArcaneElectricalSurgeMaterial,
  createArcanePortalMaterial,
  createArcaneWallLightningMaterial,
  type ArcanePortalHandle,
} from '../shaders/ArcanePortalShader';
import {
  createAttackRangeRingMesh,
  resolveStructureAttackRange,
  type AttackRangeRingHandle,
} from './structureRangeRing';
import {
  StructureMeshResourceCache,
  computeStructurePieceSpecs,
  tryCreateStructureModelGroup,
  type StructureHighlightState,
  type StructurePieceSpec,
} from './structureMeshFactory';

export interface StructureLayerOptions {
  resolveDefinition?: StructureDefinitionResolver;
  instantiateAsset?: (key: string) => InstantiatedModelAsset | null;
  getLoadedAsset?: (key: string) => LoadedModelAsset | null;
  subscribeAssetChanges?: (listener: () => void) => () => void;
}

interface InstancedTemplateEntry {
  parts: InstancedMeshPart[];
  ownedGeometries: THREE.BufferGeometry[];
  boundingBox: THREE.Box3;
  disposeTemplate?: () => void;
}

interface BatchSlotRef {
  mesh: THREE.InstancedMesh;
  instanceId: number;
}

interface PooledInstancedBatch {
  mesh: THREE.InstancedMesh;
  capacity: number;
  activeCount: number;
  ids: string[];
}

const CHUNK_SIZE = 24;
const HALF_CHUNK = CHUNK_SIZE / 2;
const MIN_BATCH_CAPACITY = 16;

function nextBatchCapacity(required: number): number {
  let cap = MIN_BATCH_CAPACITY;
  while (cap < required) {
    cap *= 2;
  }
  return cap;
}

function computeChunkCoord(value: number): number {
  return Math.floor((value + HALF_CHUNK) / CHUNK_SIZE);
}

function formatBatchName(
  assetKey: string,
  partIndex: number,
  cx: number,
  cz: number
): string {
  if (cx === 0 && cz === 0) {
    return `StructureBatch_${assetKey}_${partIndex}`;
  }
  return `StructureBatch_${assetKey}_${partIndex}_c${cx}_${cz}`;
}

function computeStructuresLayoutSignature(
  structures: readonly StructureSnapshot[]
): string {
  if (structures.length === 0) {
    return '';
  }
  const parts: string[] = [];
  for (let i = 0; i < structures.length; i += 1) {
    const s = structures[i];
    parts.push(
      `${s.id}:${s.structureId}:${s.x}:${s.y}:${s.z}:${s.rotationY}:${s.interactionState ?? ''}`
    );
  }
  return parts.join('|');
}

interface StructureEntry {
  id: string;
  structureId: string;
  variantKey: string;
  renderKind: 'model' | 'primitive';
  isInstanced: boolean;
  group: THREE.Group | null;
  x: number;
  y: number;
  z: number;
  visualRotationY: number;
  pieces: StructurePieceSpec[] | null;
  worldBounds: THREE.Box3 | null;
  disposeModel: (() => void) | null;
  doorLeft: THREE.Object3D | null;
  doorRight: THREE.Object3D | null;
  turretHead: THREE.Object3D | null;
  turretBaseX: number;
  turretBaseZ: number;
  crystalCore: THREE.Object3D | null;
  crystalBaseY: number;
  crystalMat: THREE.MeshStandardMaterial | null;
  portalHandle: ArcanePortalHandle | null;
  gateSurgeHandle: ArcanePortalHandle | null;
  wallLightningHandle: ArcanePortalHandle | null;
  currentPortalOpen: number;
  beaconMat: THREE.MeshStandardMaterial | null;
  targetTurretYaw: number;
  currentTurretYaw: number;
  attackAnimSeconds: number;
  runePulseTime: number;
  pulseSpeedScale: number;
  hasContinuousAnim: boolean;
  currentDoorAngle: number;
  targetDoorAngle: number;
  hitFlashSeconds: number;
}

const GATE_OPEN_ANGLE_RAD = 1.48;
const GATE_SWING_SPEED_RAD = 6.5;
const STRUCTURE_HIT_FLASH_SECONDS = 0.16;
const WHITE_COLOR = new THREE.Color('#ffffff');
const FLASH_COLOR = new THREE.Color('#ff8a65');
const UP_AXIS = new THREE.Vector3(0, 1, 0);

/**
 * Renders placed structures grounded at Y = 0 and diffs `WorldRenderState.structures` by ID.
 * - Non-interactive GLB structures (wood walls, arms, posts, towers, keep) are batched into
 *   `THREE.InstancedMesh` draws keyed by `(assetKey, partIndex)` for O(1) draw-call scaling.
 * - Interactive GLB structures (wood gates with swinging doors) remain dynamic groups.
 * - Procedural fallback structures share cached BoxGeometries via StructureMeshResourceCache.
 * - Hover/selection highlights share a single unit-box EdgesGeometry across all model structures.
 */
export class StructureLayer implements SceneLayer {
  readonly id = 'structures';
  readonly subscribedStates = [
    'structures',
    'selectedStructureId',
    'selectedStructureIds',
    'hoveredStructureId',
  ] as const;
  readonly subscribedEvents = ['evt:structure:hit', 'evt:structure:attack'] as const;

  private scene: THREE.Scene | null = null;
  private root: THREE.Group | null = null;
  private readonly resolveDefinition: StructureDefinitionResolver;
  private readonly instantiateAsset: (key: string) => InstantiatedModelAsset | null;
  private readonly getLoadedAsset: (key: string) => LoadedModelAsset | null;
  private readonly subscribeAssetChanges: (listener: () => void) => () => void;
  private readonly meshCache = new StructureMeshResourceCache();
  private readonly entries = new Map<string, StructureEntry>();
  private readonly highlightedIds = new Set<string>();
  private readonly activeTickIds = new Set<string>();
  private readonly activeSyncIds = new Set<string>();
  private readonly usedBatchKeys = new Set<string>();
  private readonly matrixPool: THREE.Matrix4[] = [];
  private hitFlashOutlineEntryId: string | null = null;
  private readonly instancedTemplates = new Map<string, InstancedTemplateEntry>();
  private readonly batchPool = new Map<string, PooledInstancedBatch>();
  private readonly structureBatchSlots = new Map<string, BatchSlotRef[]>();

  private sharedOutlineGeometry: THREE.EdgesGeometry | null = null;
  private selectedOutline: THREE.LineSegments | null = null;
  private multiSelectedOutlines: THREE.LineSegments[] = [];
  private hoveredOutline: THREE.LineSegments | null = null;
  private attackRangeRing: AttackRangeRingHandle | null = null;

  private readonly scratchStructMatrix = new THREE.Matrix4();
  private readonly scratchPieceMatrix = new THREE.Matrix4();
  private readonly scratchWorldMatrix = new THREE.Matrix4();
  private readonly scratchQuat = new THREE.Quaternion();
  private readonly scratchPos = new THREE.Vector3();
  private readonly scratchScale = new THREE.Vector3();
  private readonly scratchBounds = new THREE.Box3();
  private readonly scratchCenter = new THREE.Vector3();
  private readonly scratchSize = new THREE.Vector3();
  private readonly scratchHit = new THREE.Vector3();

  private unsubscribeAssets: (() => void) | null = null;
  private lastStructures: readonly StructureSnapshot[] = [];
  private lastLayoutSignature = '';
  private hasPrimitiveEntries = false;
  private lastSelectedId: string | null = null;
  private lastSelectedIds: readonly string[] = [];
  private lastHoveredId: string | null = null;
  private batchesDirty = false;

  constructor(
    optionsOrResolver:
      | StructureDefinitionResolver
      | StructureLayerOptions = getStructureDefinition
  ) {
    if (typeof optionsOrResolver === 'function') {
      this.resolveDefinition = optionsOrResolver;
      this.instantiateAsset = (key) => assetManager.instantiateAsset(key);
      this.getLoadedAsset = (key) => assetManager.getLoadedAsset(key);
      this.subscribeAssetChanges = (listener) => assetManager.subscribe(listener);
      return;
    }
    this.resolveDefinition = optionsOrResolver.resolveDefinition ?? getStructureDefinition;
    this.instantiateAsset =
      optionsOrResolver.instantiateAsset ?? ((key) => assetManager.instantiateAsset(key));
    this.getLoadedAsset =
      optionsOrResolver.getLoadedAsset ??
      (optionsOrResolver.instantiateAsset
        ? () => null
        : (key) => assetManager.getLoadedAsset(key));
    this.subscribeAssetChanges =
      optionsOrResolver.subscribeAssetChanges ??
      ((listener) => assetManager.subscribe(listener));
  }

  init({ scene }: SceneContext): void {
    this.scene = scene;
    const root = new THREE.Group();
    root.name = 'StructureLayer';
    this.root = root;

    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const sharedOutlineGeo = new THREE.EdgesGeometry(unitBox);
    unitBox.dispose();
    this.sharedOutlineGeometry = sharedOutlineGeo;

    const selectedOutline = new THREE.LineSegments(
      sharedOutlineGeo,
      this.meshCache.getEdgeMaterial('selected')
    );
    selectedOutline.name = 'StructureHighlight_Selected';
    selectedOutline.visible = false;
    selectedOutline.userData.isHighlightOutline = true;

    const hoveredOutline = new THREE.LineSegments(
      sharedOutlineGeo,
      this.meshCache.getEdgeMaterial('hovered')
    );
    hoveredOutline.name = 'StructureHighlight_Hovered';
    hoveredOutline.visible = false;
    hoveredOutline.userData.isHighlightOutline = true;

    this.selectedOutline = selectedOutline;
    this.hoveredOutline = hoveredOutline;
    this.attackRangeRing = createAttackRangeRingMesh();
    root.add(selectedOutline, hoveredOutline, this.attackRangeRing.group);
    scene.add(root);

    this.unsubscribeAssets = this.subscribeAssetChanges(() => {
      if (this.root && this.lastStructures.length > 0) {
        this.syncAllStructures(this.lastStructures, true);
        this.syncHighlights(this.lastSelectedIds, this.lastHoveredId);
      }
    });
  }

  onStateChange(changed: ReadonlySet<WorldStateKey>, state: WorldRenderState): void {
    if (!this.root) {
      return;
    }

    if (changed.has('structures')) {
      this.lastStructures = state.structures ?? [];
      this.syncAllStructures(this.lastStructures);
    }

    if (
      changed.has('structures') ||
      changed.has('selectedStructureId') ||
      changed.has('selectedStructureIds') ||
      changed.has('hoveredStructureId')
    ) {
      this.lastSelectedId = state.selectedStructureId ?? null;
      this.lastSelectedIds =
        state.selectedStructureIds && state.selectedStructureIds.length > 0
          ? state.selectedStructureIds
          : this.lastSelectedId
            ? [this.lastSelectedId]
            : [];
      this.lastHoveredId = state.hoveredStructureId ?? null;
      this.syncHighlights(this.lastSelectedIds, this.lastHoveredId);
    }
  }

  onEvent(event: EngineEvent): void {
    if (event.type === 'evt:structure:attack') {
      const entry = this.entries.get(event.payload.structureId);
      if (!entry) {
        return;
      }
      entry.targetTurretYaw = event.payload.aimYaw - entry.visualRotationY;
      entry.attackAnimSeconds = entry.crystalCore ? 0.6 : 0.55;
      this.activeTickIds.add(entry.id);
      return;
    }
    if (event.type !== 'evt:structure:hit') {
      return;
    }
    const entry = this.entries.get(event.payload.structureId);
    if (!entry) {
      return;
    }
    entry.hitFlashSeconds = STRUCTURE_HIT_FLASH_SECONDS;
    this.activeTickIds.add(entry.id);
    if (entry.isInstanced) {
      this.setInstancedEntryColor(entry.id, FLASH_COLOR);
      return;
    }
    this.hitFlashOutlineEntryId = entry.id;
    this.setEntryHighlight(entry, 'hovered');
  }

  onTick(dtSeconds: number): void {
    if (dtSeconds <= 0 || this.activeTickIds.size === 0) {
      return;
    }
    for (const id of Array.from(this.activeTickIds)) {
      const entry = this.entries.get(id);
      if (!entry) {
        this.activeTickIds.delete(id);
        continue;
      }

      let stillActive = entry.hasContinuousAnim;
      if (entry.doorLeft || entry.doorRight) {
        const diff = entry.targetDoorAngle - entry.currentDoorAngle;
        if (Math.abs(diff) > 0.002) {
          const step = Math.min(Math.abs(diff), GATE_SWING_SPEED_RAD * dtSeconds);
          entry.currentDoorAngle += Math.sign(diff) * step;
          stillActive = true;
        } else {
          entry.currentDoorAngle = entry.targetDoorAngle;
        }
        if (entry.doorLeft) {
          entry.doorLeft.rotation.y = -entry.currentDoorAngle;
        }
        if (entry.doorRight) {
          entry.doorRight.rotation.y = entry.currentDoorAngle;
        }
      }

      if (entry.attackAnimSeconds > 0) {
        entry.attackAnimSeconds = Math.max(0, entry.attackAnimSeconds - dtSeconds);
        stillActive = true;
      }

      if (entry.turretHead) {
        const diff = entry.targetTurretYaw - entry.currentTurretYaw;
        const wrapped = Math.atan2(Math.sin(diff), Math.cos(diff));
        if (Math.abs(wrapped) > 0.01) {
          entry.currentTurretYaw += wrapped * Math.min(1, dtSeconds * 10);
          entry.turretHead.rotation.y = entry.currentTurretYaw;
          stillActive = true;
        } else {
          entry.currentTurretYaw = entry.targetTurretYaw;
          entry.turretHead.rotation.y = entry.currentTurretYaw;
        }
        const recoil =
          entry.attackAnimSeconds > 0
            ? Math.max(0, Math.sin(entry.attackAnimSeconds * 12) * 0.12)
            : 0;
        entry.turretHead.position.x =
          entry.turretBaseX - Math.sin(entry.currentTurretYaw) * recoil;
        entry.turretHead.position.z =
          entry.turretBaseZ - Math.cos(entry.currentTurretYaw) * recoil;
      }

      if (entry.crystalCore) {
        entry.runePulseTime += dtSeconds * entry.pulseSpeedScale;
        const surge = entry.attackAnimSeconds > 0 ? Math.min(1, entry.attackAnimSeconds / 0.6) : 0;
        const surgePulse = Math.sin(surge * Math.PI);
        entry.crystalCore.rotation.y += dtSeconds * (1.3 * entry.pulseSpeedScale + surge * 6.5);
        entry.crystalCore.position.y =
          entry.crystalBaseY + Math.sin(entry.runePulseTime * 2.4) * 0.14 + surgePulse * 0.38;
        const scaleFactor = 1 + surgePulse * 0.32;
        entry.crystalCore.scale.setScalar(scaleFactor);
        if (entry.crystalMat) {
          entry.crystalMat.emissiveIntensity =
            1.65 + Math.sin(entry.runePulseTime * 3.0) * 0.35 + surge * 2.55;
        }
      }

      if (entry.portalHandle || entry.gateSurgeHandle) {
        const targetOpen = entry.targetDoorAngle > 0.1 ? 1 : 0;
        const diff = targetOpen - entry.currentPortalOpen;
        if (Math.abs(diff) > 0.002) {
          const step = Math.min(Math.abs(diff), dtSeconds * 3.4);
          entry.currentPortalOpen += Math.sign(diff) * step;
        } else {
          entry.currentPortalOpen = targetOpen;
        }
        if (entry.portalHandle) {
          entry.portalHandle.update(dtSeconds);
          entry.portalHandle.setOpenAmount(entry.currentPortalOpen);
        }
        if (entry.gateSurgeHandle) {
          entry.gateSurgeHandle.update(dtSeconds);
          entry.gateSurgeHandle.setOpenAmount(entry.currentPortalOpen);
        }
      }

      if (entry.wallLightningHandle) {
        entry.wallLightningHandle.update(dtSeconds);
      }

      if (entry.beaconMat) {
        entry.runePulseTime += dtSeconds * entry.pulseSpeedScale;
        entry.beaconMat.emissiveIntensity =
          1.4 + Math.sin(entry.runePulseTime * 2.2) * 0.35;
      }

      if (entry.hitFlashSeconds > 0) {
        entry.hitFlashSeconds = Math.max(0, entry.hitFlashSeconds - dtSeconds);
        if (entry.hitFlashSeconds > 0) {
          stillActive = true;
        } else if (entry.isInstanced) {
          this.setInstancedEntryColor(id, WHITE_COLOR);
        } else {
          this.restoreEntryHighlight(entry);
        }
      }

      if (!stillActive) {
        this.activeTickIds.delete(id);
      }
    }
  }

  pickStructure(raycaster: THREE.Raycaster): string | null {
    if (!this.root || this.entries.size === 0) {
      return null;
    }

    let bestId: string | null = null;
    let bestDistSq = Infinity;
    const origin = raycaster.ray.origin;
    for (const entry of this.entries.values()) {
      if (!entry.worldBounds || entry.worldBounds.isEmpty()) {
        continue;
      }
      const hit = raycaster.ray.intersectBox(entry.worldBounds, this.scratchHit);
      if (!hit) {
        continue;
      }
      const distSq = origin.distanceToSquared(hit);
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        bestId = entry.id;
      }
    }
    return bestId;
  }

  getStructureCount(): number {
    return this.entries.size;
  }

  getInstancedBatchCount(): number {
    let active = 0;
    for (const batch of this.batchPool.values()) {
      if (batch.activeCount > 0) {
        active += 1;
      }
    }
    return active;
  }

  getEntryRenderKind(id: string): 'model' | 'primitive' | null {
    return this.entries.get(id)?.renderKind ?? null;
  }

  dispose(): void {
    this.unsubscribeAssets?.();
    this.unsubscribeAssets = null;

    this.clearBatchMeshes();
    for (const [id, entry] of this.entries) {
      this.removeEntry(id, entry);
    }
    this.highlightedIds.clear();
    this.activeTickIds.clear();
    this.lastLayoutSignature = '';
    this.hasPrimitiveEntries = false;

    for (const template of this.instancedTemplates.values()) {
      for (const geo of template.ownedGeometries) {
        geo.dispose();
      }
      template.disposeTemplate?.();
    }
    this.instancedTemplates.clear();

    if (this.root) {
      if (this.selectedOutline) {
        this.root.remove(this.selectedOutline);
      }
      for (const mo of this.multiSelectedOutlines) {
        this.root.remove(mo);
      }
      this.multiSelectedOutlines.length = 0;
      if (this.hoveredOutline) {
        this.root.remove(this.hoveredOutline);
      }
      if (this.scene) {
        this.scene.remove(this.root);
      }
    }
    this.sharedOutlineGeometry?.dispose();
    this.sharedOutlineGeometry = null;
    this.attackRangeRing?.dispose();
    this.attackRangeRing = null;
    this.selectedOutline = null;
    this.hoveredOutline = null;

    this.meshCache.dispose();
    this.root = null;
    this.scene = null;
  }

  private resolveInstancedTemplate(assetKey: string): InstancedTemplateEntry | null {
    const cached = this.instancedTemplates.get(assetKey);
    if (cached) {
      return cached;
    }

    const loaded = this.getLoadedAsset(assetKey);
    if (loaded) {
      const extracted = extractAssetInstancedParts(loaded.scene);
      if (extracted.parts.length === 0) {
        return null;
      }
      const template: InstancedTemplateEntry = {
        parts: extracted.parts,
        ownedGeometries: extracted.ownedGeometries,
        boundingBox: loaded.boundingBox.clone(),
      };
      this.instancedTemplates.set(assetKey, template);
      return template;
    }

    const inst = this.instantiateAsset(assetKey);
    if (!inst) {
      return null;
    }
    const extracted = extractAssetInstancedParts(inst.root);
    if (extracted.parts.length === 0) {
      inst.dispose();
      return null;
    }
    const template: InstancedTemplateEntry = {
      parts: extracted.parts,
      ownedGeometries: extracted.ownedGeometries,
      boundingBox: inst.boundingBox.clone(),
      disposeTemplate: () => inst.dispose(),
    };
    this.instancedTemplates.set(assetKey, template);
    return template;
  }

  private computeWorldBoundsFromPieces(
    x: number,
    y: number,
    z: number,
    rotationY: number,
    pieces: readonly StructurePieceSpec[]
  ): THREE.Box3 {
    const bounds = new THREE.Box3();
    this.scratchPos.set(x, y, z);
    this.scratchQuat.setFromAxisAngle(UP_AXIS, rotationY);
    this.scratchScale.set(1, 1, 1);
    this.scratchStructMatrix.compose(this.scratchPos, this.scratchQuat, this.scratchScale);

    for (const piece of pieces) {
      const template = this.instancedTemplates.get(piece.assetKey);
      if (!template) {
        continue;
      }
      this.scratchPos.set(piece.posX, 0, piece.posZ);
      this.scratchQuat.setFromAxisAngle(UP_AXIS, piece.rotY);
      this.scratchScale.set(piece.scaleX, 1, 1);
      this.scratchPieceMatrix.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      this.scratchWorldMatrix.multiplyMatrices(
        this.scratchStructMatrix,
        this.scratchPieceMatrix
      );
      this.scratchBounds.copy(template.boundingBox).applyMatrix4(this.scratchWorldMatrix);
      bounds.union(this.scratchBounds);
    }
    return bounds;
  }

  private syncAllStructures(
    structures: readonly StructureSnapshot[],
    force = false
  ): void {
    const layoutSig = computeStructuresLayoutSignature(structures);
    if (!force && layoutSig === this.lastLayoutSignature && !this.hasPrimitiveEntries) {
      return;
    }
    this.lastLayoutSignature = layoutSig;

    const activeIds = this.activeSyncIds;
    activeIds.clear();
    const wallProfiles = computeAllWallConnectionProfiles(
      structures,
      this.resolveDefinition
    );

    this.batchesDirty = false;
    for (const structure of structures) {
      activeIds.add(structure.id);
      this.syncStructure(structure, wallProfiles.get(structure.id));
    }

    for (const [id, entry] of this.entries) {
      if (!activeIds.has(id)) {
        this.removeEntry(id, entry);
      }
    }

    this.hasPrimitiveEntries = false;
    for (const entry of this.entries.values()) {
      if (entry.renderKind === 'primitive') {
        this.hasPrimitiveEntries = true;
        break;
      }
    }

    if (this.batchesDirty) {
      this.rebuildInstancedBatches();
      this.batchesDirty = false;
    }
  }

  private setInstancedEntryColor(id: string, color: THREE.Color): void {
    const slots = this.structureBatchSlots.get(id);
    if (!slots) {
      return;
    }
    for (const slot of slots) {
      slot.mesh.setColorAt(slot.instanceId, color);
      if (slot.mesh.instanceColor) {
        slot.mesh.instanceColor.needsUpdate = true;
      }
    }
  }

  private fitOutlineToBounds(outline: THREE.LineSegments | null, bounds: THREE.Box3 | null): void {
    if (!outline || !bounds || bounds.isEmpty()) {
      if (outline) {
        outline.visible = false;
      }
      return;
    }
    bounds.getCenter(this.scratchCenter);
    bounds.getSize(this.scratchSize);
    outline.position.copy(this.scratchCenter);
    outline.scale.set(
      Math.max(0.1, this.scratchSize.x) * 1.02,
      Math.max(0.1, this.scratchSize.y) * 1.02,
      Math.max(0.1, this.scratchSize.z) * 1.02
    );
    outline.visible = true;
  }

  private restoreEntryHighlight(entry: StructureEntry): void {
    const state: StructureHighlightState =
      entry.id === this.lastSelectedId
        ? 'selected'
        : entry.id === this.lastHoveredId
          ? 'hovered'
          : 'none';
    this.setEntryHighlight(entry, state);
  }

  private setEntryHighlight(entry: StructureEntry, state: StructureHighlightState): void {
    if (entry.renderKind === 'model') {
      if (state === 'selected') {
        this.fitOutlineToBounds(this.selectedOutline, entry.worldBounds);
      } else if (state === 'hovered') {
        this.fitOutlineToBounds(this.hoveredOutline, entry.worldBounds);
      } else if (
        this.hoveredOutline &&
        (entry.id === this.lastHoveredId || entry.id === this.hitFlashOutlineEntryId)
      ) {
        this.hoveredOutline.visible = false;
        if (entry.id === this.hitFlashOutlineEntryId) {
          this.hitFlashOutlineEntryId = null;
        }
      }
      return;
    }
    if (entry.group) {
      this.meshCache.setHighlightState(entry.group, state);
    }
  }

  private syncHighlights(
    selectedIds: readonly string[],
    hoveredId: string | null
  ): void {
    for (const prevId of this.highlightedIds) {
      const entry = this.entries.get(prevId);
      if (entry && entry.renderKind === 'primitive' && entry.group) {
        this.meshCache.setHighlightState(entry.group, 'none');
      }
    }
    this.highlightedIds.clear();

    if (this.selectedOutline) {
      this.selectedOutline.visible = false;
    }
    for (const mo of this.multiSelectedOutlines) {
      mo.visible = false;
    }
    if (this.hoveredOutline) {
      this.hoveredOutline.visible = false;
    }

    const selectedSet = new Set(selectedIds);
    if (hoveredId && !selectedSet.has(hoveredId)) {
      const hovered = this.entries.get(hoveredId);
      if (hovered) {
        if (hovered.renderKind === 'model') {
          this.fitOutlineToBounds(this.hoveredOutline, hovered.worldBounds);
        } else if (hovered.group) {
          this.meshCache.setHighlightState(hovered.group, 'hovered');
        }
        this.highlightedIds.add(hoveredId);
      }
    }

    let poolIdx = 0;
    for (const selId of selectedIds) {
      const selected = this.entries.get(selId);
      if (!selected) {
        continue;
      }
      if (selected.renderKind === 'model') {
        let outline: THREE.LineSegments | null = null;
        if (poolIdx === 0) {
          outline = this.selectedOutline;
        } else {
          outline = this.multiSelectedOutlines[poolIdx - 1] ?? null;
          if (!outline && this.sharedOutlineGeometry && this.root) {
            outline = new THREE.LineSegments(
              this.sharedOutlineGeometry,
              this.meshCache.getEdgeMaterial('selected')
            );
            outline.userData.isHighlightOutline = true;
            this.root.add(outline);
            this.multiSelectedOutlines.push(outline);
          }
        }
        this.fitOutlineToBounds(outline, selected.worldBounds);
        poolIdx += 1;
      } else if (selected.group) {
        this.meshCache.setHighlightState(selected.group, 'selected');
      }
      this.highlightedIds.add(selId);
    }

    if (this.attackRangeRing) {
      if (selectedIds.length === 1) {
        const selected = this.entries.get(selectedIds[0]);
        const range = selected
          ? resolveStructureAttackRange(this.resolveDefinition(selected.structureId))
          : null;
        if (selected && range) {
          this.attackRangeRing.setRange(
            selected.x,
            selected.z,
            range.radiusMeters,
            range.colorHex
          );
        } else {
          this.attackRangeRing.hide();
        }
      } else {
        this.attackRangeRing.hide();
      }
    }
  }

  private syncStructure(
    structure: StructureSnapshot,
    wallProfile?: WallConnectionProfile
  ): void {
    if (!this.root) {
      return;
    }

    const def = this.resolveDefinition(structure.structureId);
    if (!def) {
      const stale = this.entries.get(structure.id);
      if (stale) {
        this.removeEntry(structure.id, stale);
      }
      return;
    }

    const nextVariantKey = wallProfile
      ? formatWallVariantKey(structure.structureId, wallProfile)
      : structure.structureId;
    const visualRotationY = wallProfile
      ? wallProfile.visualRotationY
      : structure.rotationY;

    const existing = this.entries.get(structure.id);
    const hasModelConfig = Boolean(def.assetKey || def.wallAssetKeys);
    const hasDynamicVisuals = Boolean(def.interaction || def.turret || def.shaderEffects);
    const canInstance = hasModelConfig && !hasDynamicVisuals;
    const shouldAttemptUpgrade =
      existing?.renderKind === 'primitive' && hasModelConfig;
    const targetDoorAngle =
      def.interaction && structure.interactionState === 'open'
        ? GATE_OPEN_ANGLE_RAD
        : 0;

    if (
      existing &&
      existing.structureId === structure.structureId &&
      existing.variantKey === nextVariantKey &&
      !shouldAttemptUpgrade
    ) {
      const moved =
        existing.x !== structure.x ||
        existing.y !== structure.y ||
        existing.z !== structure.z ||
        existing.visualRotationY !== visualRotationY;
      existing.x = structure.x;
      existing.y = structure.y;
      existing.z = structure.z;
      existing.visualRotationY = visualRotationY;
      existing.targetDoorAngle = targetDoorAngle;
      if (existing.isInstanced && moved) {
        existing.worldBounds = existing.pieces
          ? this.computeWorldBoundsFromPieces(
              structure.x,
              structure.y,
              structure.z,
              visualRotationY,
              existing.pieces
            )
          : null;
        this.batchesDirty = true;
      } else if (existing.group) {
        existing.group.position.set(structure.x, structure.y, structure.z);
        existing.group.rotation.y = visualRotationY;
        if (moved) {
          existing.group.updateMatrixWorld(true);
          existing.worldBounds = new THREE.Box3().setFromObject(existing.group);
        }
      }
      if (Math.abs(existing.targetDoorAngle - existing.currentDoorAngle) > 0.002) {
        this.activeTickIds.add(existing.id);
      }
      return;
    }

    if (canInstance) {
      const pieces = computeStructurePieceSpecs(def, wallProfile);
      const templatesReady =
        pieces !== null &&
        pieces.every((piece) => this.resolveInstancedTemplate(piece.assetKey) !== null);
      if (templatesReady && pieces) {
        const prevFlash = existing?.hitFlashSeconds ?? 0;
        if (existing) {
          this.removeEntry(structure.id, existing);
        }
        const worldBounds = this.computeWorldBoundsFromPieces(
          structure.x,
          structure.y,
          structure.z,
          visualRotationY,
          pieces
        );
        this.entries.set(structure.id, {
          id: structure.id,
          structureId: structure.structureId,
          variantKey: nextVariantKey,
          renderKind: 'model',
          isInstanced: true,
          group: null,
          x: structure.x,
          y: structure.y,
          z: structure.z,
          visualRotationY,
          pieces,
          worldBounds,
          disposeModel: null,
          doorLeft: null,
          doorRight: null,
          turretHead: null,
          turretBaseX: 0,
          turretBaseZ: 0,
          crystalCore: null,
          crystalBaseY: 0,
          crystalMat: null,
          portalHandle: null,
          gateSurgeHandle: null,
          wallLightningHandle: null,
          currentPortalOpen: 0,
          beaconMat: null,
          targetTurretYaw: 0,
          currentTurretYaw: 0,
          attackAnimSeconds: 0,
          runePulseTime: 0,
          pulseSpeedScale: 1,
          hasContinuousAnim: false,
          currentDoorAngle: 0,
          targetDoorAngle: 0,
          hitFlashSeconds: prevFlash,
        });
        if (prevFlash > 0) {
          this.activeTickIds.add(structure.id);
        }
        this.batchesDirty = true;
        return;
      }
    }

    const assembled = hasModelConfig
      ? tryCreateStructureModelGroup(def, wallProfile, this.instantiateAsset)
      : null;

    if (
      existing &&
      shouldAttemptUpgrade &&
      !assembled &&
      existing.variantKey === nextVariantKey
    ) {
      existing.x = structure.x;
      existing.y = structure.y;
      existing.z = structure.z;
      existing.visualRotationY = visualRotationY;
      existing.targetDoorAngle = targetDoorAngle;
      if (existing.group) {
        existing.group.position.set(structure.x, structure.y, structure.z);
        existing.group.rotation.y = visualRotationY;
      }
      if (Math.abs(existing.targetDoorAngle - existing.currentDoorAngle) > 0.002) {
        this.activeTickIds.add(existing.id);
      }
      return;
    }

    const prevDoorAngle = existing?.currentDoorAngle ?? targetDoorAngle;
    if (existing) {
      this.removeEntry(structure.id, existing);
    }

    let group: THREE.Group;
    let renderKind: 'model' | 'primitive' = 'primitive';
    let disposeModel: (() => void) | null = null;

    if (assembled) {
      group = assembled.group;
      renderKind = 'model';
      disposeModel = assembled.dispose;
    } else {
      group = this.meshCache.createInstance(def, wallProfile);
    }

    const doorLeft = def.interaction ? group.getObjectByName('Gate_Door_L') ?? null : null;
    const doorRight = def.interaction ? group.getObjectByName('Gate_Door_R') ?? null : null;
    if (doorLeft) {
      doorLeft.rotation.y = -prevDoorAngle;
    }
    if (doorRight) {
      doorRight.rotation.y = prevDoorAngle;
    }

    const turretHead = def.turret ? group.getObjectByName('Turret_Head') ?? null : null;
    const crystalCore = def.shaderEffects?.crystalSpinGlow
      ? group.getObjectByName('Crystal_Core') ?? null
      : null;
    let crystalMat: THREE.MeshStandardMaterial | null = null;
    if (crystalCore instanceof THREE.Mesh && crystalCore.material instanceof THREE.MeshStandardMaterial) {
      crystalMat = crystalCore.material.clone();
      crystalCore.material = crystalMat;
    }

    let portalHandle: ArcanePortalHandle | null = null;
    let gateSurgeHandle: ArcanePortalHandle | null = null;
    const initialPortalOpen = targetDoorAngle > 0.1 ? 1 : 0;
    const portalSpec = def.shaderEffects?.portalSwirl;
    if (portalSpec) {
      const portalObj = group.getObjectByName('Gate_Portal_Energy');
      if (portalObj instanceof THREE.Mesh) {
        portalHandle = createArcanePortalMaterial(
          portalSpec.colorPrimary,
          portalSpec.colorSecondary,
          portalObj.geometry
        );
        portalHandle.setOpenAmount(initialPortalOpen);
        portalObj.material = portalHandle.material;
      }
      const glowObj = group.getObjectByName('Gate_Arcane_Glow');
      if (glowObj instanceof THREE.Mesh) {
        gateSurgeHandle = createArcaneElectricalSurgeMaterial(
          portalSpec.colorPrimary,
          portalSpec.colorSecondary,
          glowObj.geometry
        );
        gateSurgeHandle.setOpenAmount(initialPortalOpen);
        glowObj.material = gateSurgeHandle.material;
      }
    }

    let wallLightningHandle: ArcanePortalHandle | null = null;
    const runePulseSpec = def.shaderEffects?.runePulse;
    if (runePulseSpec) {
      const needle = runePulseSpec.materialNameContains.toLowerCase();
      const matchedMeshes: THREE.Mesh[] = [];
      group.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) {
          return;
        }
        const nameMatch = obj.name.toLowerCase().includes('wall_arcane_glow');
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const matMatch = mats.some((m) => m?.name?.toLowerCase().includes(needle));
        if (nameMatch || matMatch) {
          matchedMeshes.push(obj);
        }
      });
      if (matchedMeshes.length > 0) {
        wallLightningHandle = createArcaneWallLightningMaterial(
          '#2563eb',
          '#38bdf8',
          matchedMeshes[0].geometry
        );
        for (const mesh of matchedMeshes) {
          mesh.material = wallLightningHandle.material;
        }
      }
    }

    let beaconMat: THREE.MeshStandardMaterial | null = null;
    if (def.shaderEffects?.ownerColorBeacon) {
      const beaconObj = group.getObjectByName('Beacon_Crystal');
      if (beaconObj instanceof THREE.Mesh && beaconObj.material instanceof THREE.MeshStandardMaterial) {
        beaconMat = beaconObj.material.clone();
        const hex = structure.accentColor || '#38bdf8';
        beaconMat.color.set(hex);
        beaconMat.emissive.set(hex);
        beaconMat.emissiveIntensity = 1.6;
        beaconObj.material = beaconMat;
      }
    }

    const hasContinuousAnim = Boolean(
      crystalCore || portalHandle || gateSurgeHandle || wallLightningHandle || beaconMat
    );

    group.name = `Structure_${structure.id}`;
    group.userData.structureInstanceId = structure.id;
    group.position.set(structure.x, structure.y, structure.z);
    group.rotation.y = visualRotationY;
    this.root.add(group);

    group.updateMatrixWorld(true);
    const worldBounds = new THREE.Box3().setFromObject(group);

    const created: StructureEntry = {
      id: structure.id,
      structureId: structure.structureId,
      variantKey: nextVariantKey,
      renderKind,
      isInstanced: false,
      group,
      x: structure.x,
      y: structure.y,
      z: structure.z,
      visualRotationY,
      pieces: null,
      worldBounds,
      disposeModel,
      doorLeft,
      doorRight,
      turretHead,
      turretBaseX: turretHead?.position.x ?? 0,
      turretBaseZ: turretHead?.position.z ?? 0,
      crystalCore,
      crystalBaseY: crystalCore?.position.y ?? 0,
      crystalMat,
      portalHandle,
      gateSurgeHandle,
      wallLightningHandle,
      currentPortalOpen: initialPortalOpen,
      beaconMat,
      targetTurretYaw: 0,
      currentTurretYaw: 0,
      attackAnimSeconds: 0,
      runePulseTime: Math.random() * Math.PI * 2,
      pulseSpeedScale: 0.82 + Math.random() * 0.36,
      hasContinuousAnim,
      currentDoorAngle: prevDoorAngle,
      targetDoorAngle,
      hitFlashSeconds: 0,
    };
    this.entries.set(structure.id, created);
    if (
      created.hasContinuousAnim ||
      Math.abs(created.targetDoorAngle - created.currentDoorAngle) > 0.002
    ) {
      this.activeTickIds.add(created.id);
    }
  }

  private clearBatchMeshes(): void {
    for (const batch of this.batchPool.values()) {
      this.root?.remove(batch.mesh);
      batch.mesh.dispose();
    }
    this.batchPool.clear();
    this.structureBatchSlots.clear();
  }

  private rebuildInstancedBatches(): void {
    if (!this.root) {
      return;
    }
    this.structureBatchSlots.clear();

    const grouped = new Map<
      string,
      {
        assetKey: string;
        cx: number;
        cz: number;
        items: Array<{
          structureId: string;
          matrix: THREE.Matrix4;
          flashing: boolean;
        }>;
      }
    >();

    let matrixCursor = 0;
    for (const entry of this.entries.values()) {
      if (!entry.isInstanced || !entry.pieces) {
        continue;
      }
      const cx = computeChunkCoord(entry.x);
      const cz = computeChunkCoord(entry.z);
      this.scratchPos.set(entry.x, entry.y, entry.z);
      this.scratchQuat.setFromAxisAngle(UP_AXIS, entry.visualRotationY);
      this.scratchScale.set(1, 1, 1);
      this.scratchStructMatrix.compose(this.scratchPos, this.scratchQuat, this.scratchScale);

      for (const piece of entry.pieces) {
        this.scratchPos.set(piece.posX, 0, piece.posZ);
        this.scratchQuat.setFromAxisAngle(UP_AXIS, piece.rotY);
        this.scratchScale.set(piece.scaleX, 1, 1);
        this.scratchPieceMatrix.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
        let worldMat = this.matrixPool[matrixCursor];
        if (!worldMat) {
          worldMat = new THREE.Matrix4();
          this.matrixPool[matrixCursor] = worldMat;
        }
        matrixCursor += 1;
        worldMat.multiplyMatrices(this.scratchStructMatrix, this.scratchPieceMatrix);

        const groupKey = `${cx},${cz}|${piece.assetKey}`;
        let group = grouped.get(groupKey);
        if (!group) {
          group = { assetKey: piece.assetKey, cx, cz, items: [] };
          grouped.set(groupKey, group);
        }
        group.items.push({
          structureId: entry.id,
          matrix: worldMat,
          flashing: entry.hitFlashSeconds > 0,
        });
      }
    }

    const usedBatchKeys = this.usedBatchKeys;
    usedBatchKeys.clear();
    for (const group of grouped.values()) {
      if (group.items.length === 0) {
        continue;
      }
      const template = this.instancedTemplates.get(group.assetKey);
      if (!template) {
        continue;
      }

      for (let p = 0; p < template.parts.length; p += 1) {
        const part = template.parts[p];
        const batchKey = `${group.cx},${group.cz}|${group.assetKey}|${p}`;
        usedBatchKeys.add(batchKey);
        const batch = this.acquirePooledBatch(
          batchKey,
          formatBatchName(group.assetKey, p, group.cx, group.cz),
          part,
          group.items.length
        );
        this.populatePooledBatch(batch, group.items);
      }
    }

    for (const [key, batch] of this.batchPool.entries()) {
      if (!usedBatchKeys.has(key) && batch.activeCount > 0) {
        batch.activeCount = 0;
        batch.mesh.count = 0;
        batch.mesh.visible = false;
        batch.ids.length = 0;
      }
    }
  }

  private acquirePooledBatch(
    batchKey: string,
    name: string,
    part: InstancedMeshPart,
    requiredCount: number
  ): PooledInstancedBatch {
    const existing = this.batchPool.get(batchKey);
    if (existing && existing.capacity >= requiredCount) {
      return existing;
    }
    if (existing) {
      this.root?.remove(existing.mesh);
      existing.mesh.dispose();
    }
    const capacity = nextBatchCapacity(requiredCount);
    const mesh = new THREE.InstancedMesh(part.geometry, part.material, capacity);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;
    this.root?.add(mesh);

    const created: PooledInstancedBatch = {
      mesh,
      capacity,
      activeCount: 0,
      ids: [],
    };
    this.batchPool.set(batchKey, created);
    return created;
  }

  private populatePooledBatch(
    batch: PooledInstancedBatch,
    items: readonly { structureId: string; matrix: THREE.Matrix4; flashing: boolean }[]
  ): void {
    const mesh = batch.mesh;
    batch.ids.length = 0;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      mesh.setMatrixAt(i, item.matrix);
      mesh.setColorAt(i, item.flashing ? FLASH_COLOR : WHITE_COLOR);
      batch.ids.push(item.structureId);

      let slots = this.structureBatchSlots.get(item.structureId);
      if (!slots) {
        slots = [];
        this.structureBatchSlots.set(item.structureId, slots);
      }
      slots.push({ mesh, instanceId: i });
    }
    batch.activeCount = items.length;
    mesh.count = items.length;
    mesh.visible = true;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
    mesh.computeBoundingSphere?.();
  }

  private removeEntry(id: string, entry: StructureEntry): void {
    if (entry.isInstanced) {
      this.batchesDirty = true;
    } else if (entry.group) {
      this.root?.remove(entry.group);
    }
    entry.crystalMat?.dispose();
    entry.portalHandle?.dispose();
    entry.gateSurgeHandle?.dispose();
    entry.wallLightningHandle?.dispose();
    entry.beaconMat?.dispose();
    entry.disposeModel?.();
    this.highlightedIds.delete(id);
    this.activeTickIds.delete(id);
    this.entries.delete(id);
  }
}
