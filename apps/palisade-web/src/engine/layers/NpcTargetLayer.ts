import * as THREE from 'three';
import {
  getNpcArchetype,
  normalizeYaw,
  type NpcArchetypeDefinition,
  type NpcCombatSnapshot,
  type NpcRole,
  type Vec3,
} from '@average.dev/palisade-shared';
import { assetManager } from '../../assets/AssetManager';
import type { InstantiatedModelAsset } from '../../assets/AssetTypes';
import { ModelAnimationController } from '../animation/ModelAnimationController';
import type { EngineEvent } from '../core/EngineActions';
import type { RenderPoseRegistry } from '../core/RenderPoseRegistry';
import type {
  SceneContext,
  SceneLayer,
  WorldRenderState,
  WorldStateKey,
} from '../core/SceneLayer';

export interface NpcTargetLayerOptions {
  instantiateAsset?: (key: string) => InstantiatedModelAsset | null;
  subscribeAssetChanges?: (listener: () => void) => () => void;
}

interface NpcVisualEntry {
  id: string;
  archetypeId: string;
  role: NpcRole;
  isBoss: boolean;
  alive: boolean;
  action: NpcCombatSnapshot['action'];
  renderKind: 'model' | 'dummy';
  group: THREE.Group;
  bodyGroup: THREE.Group | null;
  modelInstance: InstantiatedModelAsset | null;
  animController: ModelAnimationController | null;
  flashMaterials: THREE.MeshStandardMaterial[];
  ownsFlashMaterials: boolean;
  archetype: NpcArchetypeDefinition | null;
  hitFlashSeconds: number;
  wasFlashing: boolean;
  wobbleSeconds: number;
  downedBlend: number;
  oneShotLockSeconds: number;
  idleDebounceSeconds: number;
  animAccumSeconds: number;
  deathPlayed: boolean;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetRotationY: number;
  currentX: number;
  currentY: number;
  currentZ: number;
  currentRotationY: number;
}

const HIT_FLASH_DURATION = 0.16;
const POSITION_LERP_RATE = 16;
const ROTATION_LERP_RATE = 14;
const TELEPORT_SNAP_DISTANCE = 6.0;
const IDLE_DEBOUNCE_DURATION = 0.12;
const DEFENDER_IDLE_ANIM_INTERVAL = 0.1;
const DEFENDER_IDLE_CULL_DIST_SQ = 32 * 32;
const DISTANT_HOSTILE_ANIM_INTERVAL = 0.05;
const DISTANT_HOSTILE_DIST_SQ = 28 * 28;
const NPC_VISIBILITY_RADIUS = 2.5;

function resolveNpcRole(npc: NpcCombatSnapshot): NpcRole {
  return npc.role ?? (npc.kind === 'training_dummy' ? 'dummy' : 'attacker');
}

function cloneEntryMaterials(root: THREE.Object3D): THREE.MeshStandardMaterial[] {
  const cloned: THREE.MeshStandardMaterial[] = [];
  const remap = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) {
      return;
    }
    const list = Array.isArray(obj.material) ? obj.material : [obj.material];
    const nextList = list.map((mat) => {
      if (!(mat instanceof THREE.MeshStandardMaterial)) {
        return mat;
      }
      const existing = remap.get(mat);
      if (existing) {
        return existing;
      }
      const copy = mat.clone();
      remap.set(mat, copy);
      cloned.push(copy);
      return copy;
    });
    obj.material = Array.isArray(obj.material) ? nextList : nextList[0];
  });
  return cloned;
}

/**
 * Renders animated GLB NPCs (Tower Archers, Goblin Raiders, Siege Brutes, Minotaur Boss)
 * driven by `NPC_ARCHETYPE_REGISTRY` + `ModelAnimationController`, with smooth transform
 * interpolation, one-shot attack/special clips, death clip clamping, hit recoil flash,
 * and automatic upgrade/fallback to procedural training dummies.
 */
export class NpcTargetLayer implements SceneLayer {
  readonly id = 'npcs';
  readonly subscribedStates = ['npcs'] as const;
  readonly subscribedEvents = [
    'evt:combat:hit',
    'evt:npc:attack',
    'evt:npc:special_attack',
  ] as const;

  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private root: THREE.Group | null = null;
  private poses: RenderPoseRegistry | undefined;
  private readonly instantiateAsset: (key: string) => InstantiatedModelAsset | null;
  private readonly subscribeAssetChanges: (listener: () => void) => () => void;
  private readonly entries = new Map<string, NpcVisualEntry>();
  private readonly activeIds = new Set<string>();
  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private readonly frustum = new THREE.Frustum();
  private readonly projScreenMatrix = new THREE.Matrix4();
  private readonly visibilitySphere = new THREE.Sphere();
  private readonly cameraPos = new THREE.Vector3();
  private readonly entryPos = new THREE.Vector3();
  private unsubscribeAssets: (() => void) | null = null;
  private lastNpcs: readonly NpcCombatSnapshot[] = [];

  constructor(options: NpcTargetLayerOptions = {}) {
    this.instantiateAsset =
      options.instantiateAsset ?? ((key) => assetManager.instantiateAsset(key));
    this.subscribeAssetChanges =
      options.subscribeAssetChanges ??
      ((listener) => assetManager.subscribe(listener));
  }

  init({ scene, camera, poses }: SceneContext): void {
    this.scene = scene;
    this.camera = camera;
    this.poses = poses;
    this.poses?.registerNpcPoseProvider(this);
    const root = new THREE.Group();
    root.name = 'NpcTargetLayer';
    this.root = root;
    scene.add(root);

    this.unsubscribeAssets = this.subscribeAssetChanges(() => {
      if (this.root && this.lastNpcs.length > 0) {
        this.syncNpcLifecycle(this.lastNpcs);
      }
    });
  }

  onStateChange(_changed: ReadonlySet<WorldStateKey>, state: WorldRenderState): void {
    this.lastNpcs = state.npcs ?? [];
    this.syncNpcLifecycle(this.lastNpcs);
  }

  onEvent(event: EngineEvent): void {
    if (event.type === 'evt:combat:hit') {
      const entry = this.entries.get(event.payload.targetId);
      if (!entry) {
        return;
      }
      entry.hitFlashSeconds = HIT_FLASH_DURATION;
      entry.wasFlashing = true;
      if (entry.renderKind === 'model' && entry.modelInstance && entry.flashMaterials.length === 0) {
        entry.flashMaterials = cloneEntryMaterials(entry.modelInstance.root);
        entry.ownsFlashMaterials = true;
      }
      if (entry.renderKind === 'dummy') {
        entry.wobbleSeconds = 0.3;
      }
      return;
    }

    if (event.type === 'evt:npc:attack') {
      const entry = this.entries.get(event.payload.npcId);
      if (!entry?.animController) {
        return;
      }
      const clipName = event.payload.clipName || entry.archetype?.animations.attack || 'Attack_1';
      entry.targetRotationY = event.payload.aimYaw;
      const duration = entry.animController.getClipDuration(clipName) ?? 0.6;
      entry.oneShotLockSeconds = Math.max(0.25, duration * 0.92);
      entry.animController.play(clipName, { loop: false, fadeSeconds: 0.08, forceRestart: true });
      return;
    }

    if (event.type === 'evt:npc:special_attack') {
      const entry = this.entries.get(event.payload.npcId);
      if (!entry?.animController) {
        return;
      }
      const clipName =
        event.payload.clipName ||
        entry.archetype?.animations.special ||
        'Special_Attack';
      entry.targetRotationY = event.payload.aimYaw;
      const duration = entry.animController.getClipDuration(clipName) ?? 1.1;
      entry.oneShotLockSeconds = Math.max(0.5, duration * 0.95);
      entry.animController.play(clipName, { loop: false, fadeSeconds: 0.1, forceRestart: true });
    }
  }

  onTick(dtSeconds: number, state: WorldRenderState): void {
    const nextNpcs = state.npcs ?? [];
    if (nextNpcs !== this.lastNpcs) {
      this.lastNpcs = nextNpcs;
      this.syncNpcLifecycle(nextNpcs);
    }
    this.stepEntries(dtSeconds);
  }

  getNpcCount(): number {
    return this.entries.size;
  }

  getEntryRenderKind(id: string): 'model' | 'dummy' | null {
    return this.entries.get(id)?.renderKind ?? null;
  }

  getVisualPosition(npcId: string): Vec3 | null {
    const entry = this.entries.get(npcId);
    if (!entry) {
      return null;
    }
    return {
      x: entry.currentX,
      y: entry.currentY + 0.5,
      z: entry.currentZ,
    };
  }

  dispose(): void {
    this.unsubscribeAssets?.();
    this.unsubscribeAssets = null;

    for (const entry of this.entries.values()) {
      this.removeEntry(entry);
    }
    this.entries.clear();
    for (const geo of this.sharedGeos) {
      geo.dispose();
    }
    this.sharedGeos.length = 0;

    if (this.scene && this.root) {
      this.scene.remove(this.root);
    }
    this.root = null;
    this.camera = null;
    this.poses?.registerNpcPoseProvider(null);
    this.poses = undefined;
    this.scene = null;
  }

  private ensureSharedGeos(): THREE.BufferGeometry[] {
    if (this.sharedGeos.length > 0) {
      return this.sharedGeos;
    }
    const base = new THREE.CylinderGeometry(0.42, 0.48, 0.14, 8);
    const post = new THREE.CylinderGeometry(0.08, 0.1, 1.5, 6);
    const torso = new THREE.CylinderGeometry(0.28, 0.24, 0.68, 7);
    const arms = new THREE.BoxGeometry(0.95, 0.12, 0.12);
    const head = new THREE.DodecahedronGeometry(0.22, 0);
    this.sharedGeos.push(base, post, torso, arms, head);
    return this.sharedGeos;
  }

  private syncNpcLifecycle(npcs: readonly NpcCombatSnapshot[]): void {
    if (!this.root) {
      return;
    }
    const activeIds = this.activeIds;
    activeIds.clear();
    for (const npc of npcs) {
      activeIds.add(npc.id);
      const arch = npc.archetypeId ? getNpcArchetype(npc.archetypeId) ?? null : null;
      const expectsModel = Boolean(arch?.assetKey && npc.kind !== 'training_dummy');

      let entry = this.entries.get(npc.id);
      const needsUpgrade =
        Boolean(entry && entry.renderKind === 'dummy' && expectsModel);

      if (needsUpgrade && arch?.assetKey) {
        const upgraded = this.tryCreateModelEntry(npc, arch);
        if (upgraded && entry) {
          upgraded.currentX = entry.currentX;
          upgraded.currentY = entry.currentY;
          upgraded.currentZ = entry.currentZ;
          upgraded.currentRotationY = entry.currentRotationY;
          upgraded.hitFlashSeconds = entry.hitFlashSeconds;
          upgraded.oneShotLockSeconds = entry.oneShotLockSeconds;
          upgraded.idleDebounceSeconds = entry.idleDebounceSeconds;
          this.removeEntry(entry);
          entry = upgraded;
          this.entries.set(npc.id, entry);
        }
      }

      if (!entry) {
        entry =
          expectsModel && arch?.assetKey
            ? this.tryCreateModelEntry(npc, arch) ?? this.createDummyEntry(npc, arch)
            : this.createDummyEntry(npc, arch);
        this.entries.set(npc.id, entry);
      }

      entry.role = resolveNpcRole(npc);
      entry.isBoss = Boolean(npc.isBoss);
      entry.alive = npc.alive;
      entry.action = npc.action;
      entry.targetX = npc.x;
      entry.targetY = npc.y - 0.5;
      entry.targetZ = npc.z;
      entry.targetRotationY = npc.rotationY;
    }

    for (const [id, entry] of this.entries) {
      if (!activeIds.has(id)) {
        this.removeEntry(entry);
        this.entries.delete(id);
      }
    }
  }

  private updateCameraFrustum(): boolean {
    const cam = this.camera;
    if (!cam || cam.position.lengthSq() <= 0.001) {
      return false;
    }
    const pm = cam.projectionMatrix.elements;
    if (pm[0] === 0 || pm[5] === 0) {
      return false;
    }
    cam.updateMatrixWorld();
    this.cameraPos.copy(cam.position);
    this.projScreenMatrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projScreenMatrix);
    return true;
  }

  private stepEntries(dtSeconds: number): void {
    if (!this.root || this.entries.size === 0) {
      return;
    }
    const frustumActive = this.updateCameraFrustum();

    for (const entry of this.entries.values()) {
      const deltaX = entry.targetX - entry.currentX;
      const deltaZ = entry.targetZ - entry.currentZ;
      const deltaDist = Math.hypot(deltaX, deltaZ);

      if (deltaDist > TELEPORT_SNAP_DISTANCE) {
        entry.currentX = entry.targetX;
        entry.currentY = entry.targetY;
        entry.currentZ = entry.targetZ;
        entry.currentRotationY = entry.targetRotationY;
      } else if (dtSeconds > 0) {
        const posAlpha = 1 - Math.exp(-POSITION_LERP_RATE * dtSeconds);
        const rotAlpha = 1 - Math.exp(-ROTATION_LERP_RATE * dtSeconds);
        entry.currentX += deltaX * posAlpha;
        entry.currentY += (entry.targetY - entry.currentY) * posAlpha;
        entry.currentZ += deltaZ * posAlpha;
        entry.currentRotationY += normalizeYaw(entry.targetRotationY - entry.currentRotationY) * rotAlpha;
      }

      entry.group.position.set(entry.currentX, entry.currentY, entry.currentZ);
      entry.group.rotation.y = entry.currentRotationY;

      if (dtSeconds > 0) {
        entry.hitFlashSeconds = Math.max(0, entry.hitFlashSeconds - dtSeconds);
        entry.wobbleSeconds = Math.max(0, entry.wobbleSeconds - dtSeconds);
        entry.oneShotLockSeconds = Math.max(0, entry.oneShotLockSeconds - dtSeconds);
      }

      if (entry.hitFlashSeconds > 0 || entry.wasFlashing) {
        const flashIntensity = entry.hitFlashSeconds / HIT_FLASH_DURATION;
        for (const mat of entry.flashMaterials) {
          mat.emissive.setRGB(0.8 * flashIntensity, 0.14 * flashIntensity, 0.14 * flashIntensity);
        }
        entry.wasFlashing = entry.hitFlashSeconds > 0;
      }

      let inFrustum = true;
      let distSq = 0;
      if (frustumActive) {
        this.entryPos.set(entry.currentX, entry.currentY + 1.0, entry.currentZ);
        this.visibilitySphere.set(this.entryPos, NPC_VISIBILITY_RADIUS);
        inFrustum = this.frustum.intersectsSphere(this.visibilitySphere);
        distSq = this.cameraPos.distanceToSquared(this.entryPos);
      }

      if (entry.role === 'defender') {
        entry.group.visible = inFrustum;
      }

      if (entry.renderKind === 'model' && entry.animController) {
        this.updateModelAnimation(entry, dtSeconds, inFrustum, distSq);
      } else if (entry.bodyGroup) {
        const targetDown = entry.alive ? 0 : 1;
        const alpha = dtSeconds > 0 ? Math.min(1, dtSeconds * 9) : 1;
        entry.downedBlend += (targetDown - entry.downedBlend) * alpha;
        const wobble =
          entry.wobbleSeconds > 0
            ? Math.sin((entry.wobbleSeconds / 0.3) * Math.PI * 3) *
              0.22 *
              (entry.wobbleSeconds / 0.3)
            : 0;
        entry.bodyGroup.rotation.x = -entry.downedBlend * (Math.PI / 2 - 0.15) + wobble;
      }
    }
  }

  private updateModelAnimation(
    entry: NpcVisualEntry,
    dtSeconds: number,
    inFrustum: boolean,
    distSq: number
  ): void {
    const controller = entry.animController;
    const arch = entry.archetype;
    if (!controller) {
      return;
    }

    if (!entry.alive) {
      if (!entry.deathPlayed) {
        entry.deathPlayed = true;
        const deathClip = arch?.animations.death;
        if (deathClip && controller.hasClip(deathClip)) {
          controller.play(deathClip, { loop: false, fadeSeconds: 0.12, forceRestart: true });
        }
      }
    } else if (entry.oneShotLockSeconds <= 0) {
      entry.deathPlayed = false;
      const moveClip = arch?.animations.move;
      const idleClip = arch?.animations.idle ?? 'Idle';
      const movingByDist =
        Math.hypot(entry.targetX - entry.currentX, entry.targetZ - entry.currentZ) > 0.06;
      const wantsMove = entry.action === 'move' || movingByDist;
      if (wantsMove && moveClip && controller.hasClip(moveClip)) {
        entry.idleDebounceSeconds = IDLE_DEBOUNCE_DURATION;
        controller.play(moveClip, { loop: true, fadeSeconds: 0.14, forceRestart: false });
      } else if (entry.idleDebounceSeconds > 0 && dtSeconds > 0 && moveClip && controller.hasClip(moveClip)) {
        entry.idleDebounceSeconds = Math.max(0, entry.idleDebounceSeconds - dtSeconds);
      } else if (controller.hasClip(idleClip)) {
        controller.play(idleClip, { loop: true, fadeSeconds: 0.16, forceRestart: false });
      }
    }

    if (dtSeconds <= 0) {
      return;
    }
    if (!inFrustum) {
      entry.animAccumSeconds = 0;
      return;
    }

    const isDefender = entry.role === 'defender';
    const isBusy = entry.oneShotLockSeconds > 0 || !entry.alive;
    if (isDefender && !isBusy) {
      if (distSq > DEFENDER_IDLE_CULL_DIST_SQ) {
        entry.animAccumSeconds = 0;
        return;
      }
      entry.animAccumSeconds += dtSeconds;
      if (entry.animAccumSeconds < DEFENDER_IDLE_ANIM_INTERVAL) {
        return;
      }
      controller.update(entry.animAccumSeconds);
      entry.animAccumSeconds = 0;
      return;
    }

    if (!isDefender && !entry.isBoss && !isBusy && distSq > DISTANT_HOSTILE_DIST_SQ) {
      entry.animAccumSeconds += dtSeconds;
      if (entry.animAccumSeconds < DISTANT_HOSTILE_ANIM_INTERVAL) {
        return;
      }
      controller.update(entry.animAccumSeconds);
      entry.animAccumSeconds = 0;
      return;
    }

    entry.animAccumSeconds = 0;
    controller.update(dtSeconds);
  }

  private tryCreateModelEntry(
    npc: NpcCombatSnapshot,
    arch: NpcArchetypeDefinition
  ): NpcVisualEntry | null {
    if (!arch.assetKey) {
      return null;
    }
    const inst = this.instantiateAsset(arch.assetKey);
    if (!inst) {
      return null;
    }

    if (arch.role === 'defender') {
      inst.root.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.castShadow = false;
          child.receiveShadow = true;
        }
      });
    }

    const group = new THREE.Group();
    group.name = `NpcModel_${npc.id}`;
    group.add(inst.root);
    group.position.set(npc.x, npc.y - 0.5, npc.z);
    group.rotation.y = npc.rotationY;
    this.root?.add(group);

    const controller = new ModelAnimationController(inst.root, inst.clips);
    const idleClip = arch.animations.idle || 'Idle';
    if (controller.hasClip(idleClip)) {
      controller.play(idleClip, { loop: true, fadeSeconds: 0, forceRestart: true });
    }

    return {
      id: npc.id,
      archetypeId: arch.id,
      role: resolveNpcRole(npc),
      isBoss: Boolean(npc.isBoss),
      alive: npc.alive,
      action: npc.action,
      renderKind: 'model',
      group,
      bodyGroup: null,
      modelInstance: inst,
      animController: controller,
      flashMaterials: [],
      ownsFlashMaterials: false,
      archetype: arch,
      hitFlashSeconds: 0,
      wasFlashing: false,
      wobbleSeconds: 0,
      downedBlend: npc.alive ? 0 : 1,
      oneShotLockSeconds: 0,
      idleDebounceSeconds: 0,
      animAccumSeconds: 0,
      deathPlayed: !npc.alive,
      targetX: npc.x,
      targetY: npc.y - 0.5,
      targetZ: npc.z,
      targetRotationY: npc.rotationY,
      currentX: npc.x,
      currentY: npc.y - 0.5,
      currentZ: npc.z,
      currentRotationY: npc.rotationY,
    };
  }

  private createDummyEntry(
    npc: NpcCombatSnapshot,
    arch: NpcArchetypeDefinition | null
  ): NpcVisualEntry {
    const [baseGeo, postGeo, torsoGeo, armsGeo, headGeo] = this.ensureSharedGeos();
    const woodMat = new THREE.MeshStandardMaterial({
      color: '#7c5333',
      flatShading: true,
      roughness: 0.85,
    });
    const burlapMat = new THREE.MeshStandardMaterial({
      color: '#c4a47c',
      flatShading: true,
      roughness: 0.9,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: '#8f2d2d',
      flatShading: true,
      roughness: 0.75,
    });

    const group = new THREE.Group();
    group.name = `NpcDummy_${npc.id}`;

    const base = new THREE.Mesh(baseGeo, woodMat);
    base.position.y = 0.07;
    base.receiveShadow = true;
    base.castShadow = true;
    group.add(base);

    const bodyGroup = new THREE.Group();
    bodyGroup.position.y = 0.12;
    const post = new THREE.Mesh(postGeo, woodMat);
    post.position.y = 0.75;
    post.castShadow = true;
    const torso = new THREE.Mesh(torsoGeo, burlapMat);
    torso.position.y = 0.98;
    torso.castShadow = true;
    const arms = new THREE.Mesh(armsGeo, woodMat);
    arms.position.y = 1.15;
    arms.castShadow = true;
    const head = new THREE.Mesh(headGeo, accentMat);
    head.position.y = 1.48;
    head.castShadow = true;

    bodyGroup.add(post, torso, arms, head);
    group.add(bodyGroup);
    group.position.set(npc.x, npc.y - 0.5, npc.z);
    group.rotation.y = npc.rotationY;
    this.root?.add(group);

    return {
      id: npc.id,
      archetypeId: npc.archetypeId ?? 'training_dummy',
      role: resolveNpcRole(npc),
      isBoss: Boolean(npc.isBoss),
      alive: npc.alive,
      action: npc.action,
      renderKind: 'dummy',
      group,
      bodyGroup,
      modelInstance: null,
      animController: null,
      flashMaterials: [woodMat, burlapMat, accentMat],
      ownsFlashMaterials: true,
      archetype: arch,
      hitFlashSeconds: 0,
      wasFlashing: false,
      wobbleSeconds: 0,
      downedBlend: npc.alive ? 0 : 1,
      oneShotLockSeconds: 0,
      idleDebounceSeconds: 0,
      animAccumSeconds: 0,
      deathPlayed: false,
      targetX: npc.x,
      targetY: npc.y - 0.5,
      targetZ: npc.z,
      targetRotationY: npc.rotationY,
      currentX: npc.x,
      currentY: npc.y - 0.5,
      currentZ: npc.z,
      currentRotationY: npc.rotationY,
    };
  }

  private removeEntry(entry: NpcVisualEntry): void {
    entry.animController?.dispose();
    this.root?.remove(entry.group);
    if (entry.ownsFlashMaterials) {
      for (const mat of entry.flashMaterials) {
        mat.dispose();
      }
    }
    entry.modelInstance?.dispose();
  }
}
