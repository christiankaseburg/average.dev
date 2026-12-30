import * as THREE from 'three';
import {
  PLAYGROUND_DEFAULT_MAP_ID,
  createInitialResourceSnapshots,
  getMapDefinition,
  getMapObjectDefinition,
  type MapDefinition,
  type ResourceNodeSnapshot,
} from '@average.dev/palisade-shared';
import { assetManager } from '../../assets/AssetManager';
import type { LoadedModelAsset } from '../../assets/AssetTypes';
import type {
  LayerRenderStats,
  SceneContext,
  SceneLayer,
  WorldRenderState,
  WorldStateKey,
} from '../core/SceneLayer';
import { applyBannerWindShader } from '../shaders/BannerWindShader';
import {
  createCrystalLightHaloBatch,
  createCrystalSpinMaterial,
} from '../shaders/CrystalSpinGlowShader';
import { applyEmissivePulseShader } from '../shaders/EmissivePulseShader';
import { FloatingRocksSystem } from '../shaders/FloatingRocksSystem';
import { createAncientStoneDeckTextures } from '../textures/duelDeckTextureGenerator';
import { createPaintedTerrainTexture } from '../textures/terrainTextureGenerator';
import { createUvGridTexture } from '../textures/uvGridTexture';
import { extractAssetInstancedParts, type InstancedMeshPart } from '../utils/threeUtils';
import { createMapObjectFallbackParts } from './mapProceduralFallbacks';

export interface MapLayerOptions {
  getLoadedAsset?: (key: string) => LoadedModelAsset | null;
  subscribeAssetChanges?: (listener: () => void) => () => void;
}

export interface MapRenderStats {
  mapPropCount: number;
  resourceCount: number;
  instancedBatchCount: number;
}

interface InstanceTransform {
  x: number;
  y: number;
  z: number;
  rotationY: number;
  scale: number;
}

/**
 * Unified world map layer supporting both the neutral Blender UV Editor grid
 * (`uv_playground`) and hybrid painted-terrain maps (`greek_wilderness`+).
 * Ground mesh/texture and prop/resource instanced batches are tracked separately
 * so asset loads or resource depletion never regenerate the 512×512 terrain texture.
 */
export class MapLayer implements SceneLayer {
  readonly id = 'world-map';
  readonly subscribedStates = [
    'mapId',
    'resources',
    'buildPreview',
    'showBuildGrid',
    'spawnGateOpen',
  ] as const;

  private readonly getLoadedAsset: (key: string) => LoadedModelAsset | null;
  private readonly subscribeAssetChanges: (listener: () => void) => () => void;

  private scene: THREE.Scene | null = null;
  private root: THREE.Group | null = null;
  private groundGroup: THREE.Group | null = null;
  private objectsGroup: THREE.Group | null = null;
  private buildGridOverlay: THREE.GridHelper | null = null;
  private unsubscribeAssets: (() => void) | null = null;
  private currentMapId = '';
  private currentAssetsSig = '';
  private currentResourcesSig = '';
  private lastMap: MapDefinition | null = null;
  private lastResources: readonly ResourceNodeSnapshot[] | undefined;
  private groundDisposables: Array<{ dispose: () => void }> = [];
  private objectDisposables: Array<{ dispose: () => void }> = [];
  private floatingRocks: FloatingRocksSystem | null = null;
  private portcullisGates: Array<{ mesh: THREE.Object3D; baseY: number }> = [];
  private spawnGateOpen = false;
  private currentPortcullisOpen = 0;
  private shaderTimeUniforms: Array<{ value: number }> = [];
  private elapsedSeconds = 0;
  private stats: MapRenderStats = {
    mapPropCount: 0,
    resourceCount: 0,
    instancedBatchCount: 0,
  };

  constructor(options: MapLayerOptions = {}) {
    this.getLoadedAsset =
      options.getLoadedAsset ?? ((key) => assetManager.getLoadedAsset(key));
    this.subscribeAssetChanges =
      options.subscribeAssetChanges ?? ((listener) => assetManager.subscribe(listener));
  }

  init({ scene }: SceneContext): void {
    this.scene = scene;
    const root = new THREE.Group();
    root.name = 'MapLayer';
    const groundGroup = new THREE.Group();
    groundGroup.name = 'MapGroundGroup';
    const objectsGroup = new THREE.Group();
    objectsGroup.name = 'MapObjectsGroup';
    root.add(groundGroup, objectsGroup);
    this.root = root;
    this.groundGroup = groundGroup;
    this.objectsGroup = objectsGroup;
    scene.add(root);

    this.unsubscribeAssets = this.subscribeAssetChanges(() => {
      if (!this.lastMap || !this.objectsGroup || this.lastMap.ground.kind === 'uv_grid') {
        return;
      }
      const nextSig = this.computeLoadedAssetsSignature(this.lastMap);
      if (nextSig !== this.currentAssetsSig) {
        this.currentAssetsSig = nextSig;
        if (this.lastMap.ground.kind === 'floating_island') {
          this.rebuildGround(this.lastMap);
        }
        this.rebuildInstancedObjects(this.lastMap, this.lastResources);
      }
    });
  }

  onStateChange(changed: ReadonlySet<WorldStateKey>, state: WorldRenderState): void {
    if (!this.root || !this.groundGroup || !this.objectsGroup) {
      return;
    }

    const nextMapId = state.mapId ?? PLAYGROUND_DEFAULT_MAP_ID;
    const nextMap =
      getMapDefinition(nextMapId) ?? getMapDefinition(PLAYGROUND_DEFAULT_MAP_ID);
    if (!nextMap) {
      return;
    }

    const resourcesChanged = changed.has('resources');
    const nextResources = state.resources;
    const nextResourcesSig = this.computeResourcesSignature(nextResources);

    if (nextMap.id !== this.currentMapId) {
      this.currentMapId = nextMap.id;
      this.lastMap = nextMap;
      this.lastResources = nextResources;
      this.currentAssetsSig = this.computeLoadedAssetsSignature(nextMap);
      this.currentResourcesSig = nextResourcesSig;
      this.rebuildGround(nextMap);
      if (nextMap.ground.kind === 'uv_grid') {
        this.clearObjects();
      } else {
        this.rebuildInstancedObjects(nextMap, nextResources);
      }
    } else if (resourcesChanged && nextResourcesSig !== this.currentResourcesSig) {
      this.lastResources = nextResources;
      this.currentResourcesSig = nextResourcesSig;
      if (nextMap.ground.kind !== 'uv_grid') {
        this.rebuildInstancedObjects(nextMap, nextResources);
      }
    }

    if (this.buildGridOverlay && nextMap.ground.kind === 'painted_terrain') {
      this.buildGridOverlay.visible =
        Boolean(state.buildPreview?.active) || Boolean(state.showBuildGrid);
    }
    if (changed.has('spawnGateOpen')) {
      this.spawnGateOpen = Boolean(state.spawnGateOpen);
    }
  }

  onTick(dtSeconds: number): void {
    if (dtSeconds <= 0) {
      return;
    }
    this.elapsedSeconds += dtSeconds;
    this.floatingRocks?.update(dtSeconds);
    if (this.portcullisGates.length > 0) {
      const targetOpen = this.spawnGateOpen ? 1 : 0;
      const diff = targetOpen - this.currentPortcullisOpen;
      if (Math.abs(diff) > 0.002) {
        const step = Math.min(Math.abs(diff), dtSeconds * 2.4);
        this.currentPortcullisOpen += Math.sign(diff) * step;
      } else {
        this.currentPortcullisOpen = targetOpen;
      }
      const scaleY = Math.max(0.12, 1 - this.currentPortcullisOpen * 0.88);
      const liftY = this.currentPortcullisOpen * 0.04;
      for (let i = 0; i < this.portcullisGates.length; i += 1) {
        const g = this.portcullisGates[i];
        g.mesh.scale.y = scaleY;
        g.mesh.position.y = g.baseY + liftY;
      }
    }
    for (let i = 0; i < this.shaderTimeUniforms.length; i += 1) {
      this.shaderTimeUniforms[i].value += dtSeconds;
    }
  }

  getMapRenderStats(): MapRenderStats {
    return { ...this.stats };
  }

  getRenderStats(): LayerRenderStats {
    return this.getMapRenderStats();
  }

  getActiveMapId(): string {
    return this.currentMapId;
  }

  dispose(): void {
    this.unsubscribeAssets?.();
    this.unsubscribeAssets = null;
    this.clearGround();
    this.clearObjects();
    if (this.scene && this.root) {
      this.scene.remove(this.root);
    }
    this.groundGroup = null;
    this.objectsGroup = null;
    this.root = null;
    this.scene = null;
    this.lastMap = null;
    this.lastResources = undefined;
  }

  private computeLoadedAssetsSignature(map: MapDefinition): string {
    const keys = new Set<string>();
    if (map.ground.islandAssetKey) {
      keys.add(map.ground.islandAssetKey);
    }
    if (map.ground.floatingRocks?.assetKey) {
      keys.add(map.ground.floatingRocks.assetKey);
    }
    for (const p of map.props) {
      const def = getMapObjectDefinition(p.objectId);
      if (def) keys.add(def.assetKey);
    }
    for (const r of map.resources) {
      const def = getMapObjectDefinition(r.objectId);
      if (def) {
        keys.add(def.assetKey);
        const depleted = def.depletedObjectId
          ? getMapObjectDefinition(def.depletedObjectId)
          : undefined;
        if (depleted) keys.add(depleted.assetKey);
      }
    }
    return Array.from(keys)
      .sort()
      .map((k) => `${k}:${this.getLoadedAsset(k) ? 1 : 0}`)
      .join('|');
  }

  private computeResourcesSignature(
    resources: readonly ResourceNodeSnapshot[] | undefined
  ): string {
    if (!resources) {
      return 'default';
    }
    return resources.map((r) => `${r.id}:${r.remaining > 0 ? 1 : 0}`).join('|');
  }

  private clearGround(): void {
    if (this.floatingRocks) {
      this.floatingRocks.dispose();
      this.floatingRocks = null;
    }
    if (this.groundGroup) {
      while (this.groundGroup.children.length > 0) {
        this.groundGroup.remove(this.groundGroup.children[0]);
      }
    }
    for (const item of this.groundDisposables) {
      item.dispose();
    }
    this.groundDisposables = [];
    this.buildGridOverlay = null;
  }

  private clearObjects(): void {
    if (this.objectsGroup) {
      while (this.objectsGroup.children.length > 0) {
        this.objectsGroup.remove(this.objectsGroup.children[0]);
      }
    }
    for (const item of this.objectDisposables) {
      item.dispose();
    }
    this.objectDisposables = [];
    this.shaderTimeUniforms = [];
    this.stats = { mapPropCount: 0, resourceCount: 0, instancedBatchCount: 0 };
  }

  private resolveMapOwnedResources(
    map: MapDefinition,
    liveResources: readonly ResourceNodeSnapshot[] | undefined
  ): readonly ResourceNodeSnapshot[] {
    if (map.resources.length === 0) {
      return [];
    }
    if (!liveResources) {
      return createInitialResourceSnapshots(map);
    }
    const allowedIds = new Set(map.resources.map((r) => r.id));
    return liveResources.filter((r) => allowedIds.has(r.id));
  }

  private rebuildGround(map: MapDefinition): void {
    this.clearGround();
    if (!this.groundGroup) {
      return;
    }
    if (map.ground.kind === 'uv_grid') {
      this.buildUvGround(map);
      return;
    }
    if (map.ground.kind === 'floating_island') {
      this.buildFloatingIslandGround(map);
      return;
    }
    this.buildPaintedTerrainGround(map);
  }

  private buildFloatingIslandGround(map: MapDefinition): void {
    if (!this.groundGroup) {
      return;
    }
    const islandKey = map.ground.islandAssetKey;
    const loaded = islandKey ? this.getLoadedAsset(islandKey) : null;

    if (loaded) {
      const cloned = loaded.scene.clone(true);
      cloned.name = `FloatingIsland_${map.id}`;
      cloned.traverse((node) => {
        if ((node as THREE.Mesh).isMesh) {
          const mesh = node as THREE.Mesh;
          mesh.receiveShadow = true;
          mesh.castShadow = true;
        }
      });
      this.groundGroup.add(cloned);
    } else {
      // Clean low-poly fallback terrace until the Meshy GLB finishes loading.
      const deckRadius = map.voidFall?.deckRadiusMeters ?? 10.6;
      const deckGeo = new THREE.CylinderGeometry(deckRadius, deckRadius * 0.96, 0.8, 32);
      const deckMat = new THREE.MeshStandardMaterial({
        color: '#c9bfab',
        roughness: 0.9,
        metalness: 0.02,
        flatShading: true,
      });
      const deck = new THREE.Mesh(deckGeo, deckMat);
      deck.position.y = -0.4;
      deck.receiveShadow = true;
      deck.castShadow = true;
      deck.name = 'FloatingIslandFallbackDeck';
      this.groundGroup.add(deck);

      const cragGeo = new THREE.ConeGeometry(deckRadius * 0.92, 9.0, 12);
      const cragMat = new THREE.MeshStandardMaterial({
        color: '#6b6255',
        roughness: 0.95,
        metalness: 0.0,
        flatShading: true,
      });
      const crag = new THREE.Mesh(cragGeo, cragMat);
      crag.rotation.x = Math.PI;
      crag.position.y = -5.3;
      this.groundGroup.add(crag);
      this.groundDisposables.push(deckGeo, deckMat, cragGeo, cragMat);
    }

    // Seamless flat carved stone flagstone tile deck flush on Y = 0
    if (map.ground.deckTexture) {
      const deckSpec = map.ground.deckTexture;
      const { colorMap, bumpMap } = createAncientStoneDeckTextures(deckSpec);
      const deckGeo = new THREE.CircleGeometry(deckSpec.radiusMeters, 48);
      deckGeo.rotateX(-Math.PI / 2);
      const deckMat = new THREE.MeshStandardMaterial({
        map: colorMap,
        bumpMap,
        bumpScale: 0.015,
        roughness: 0.9,
        metalness: 0.03,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      const deckMesh = new THREE.Mesh(deckGeo, deckMat);
      deckMesh.name = `AncientStoneDeck_${map.id}`;
      deckMesh.position.y = 0.004;
      deckMesh.receiveShadow = true;
      deckMesh.castShadow = false;
      this.groundGroup.add(deckMesh);
      this.groundDisposables.push(colorMap, bumpMap, deckGeo, deckMat);
    }

    // GPU-shader instanced floating rocks halo configured declaratively by MapDefinition
    if (map.ground.floatingRocks) {
      const rocksSpec = map.ground.floatingRocks;
      const shardAsset = rocksSpec.assetKey
        ? this.getLoadedAsset(rocksSpec.assetKey)
        : null;
      const rocks = new FloatingRocksSystem(rocksSpec, shardAsset?.scene ?? null);
      this.floatingRocks = rocks;
      this.groundGroup.add(rocks.group);
    }
  }

  private buildUvGround(map: MapDefinition): void {
    if (!this.groundGroup) {
      return;
    }
    const size = map.playableSize;
    const texture = createUvGridTexture();
    const planeGeo = new THREE.PlaneGeometry(size, size, 1, 1);
    const planeMat = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.92,
      metalness: 0.04,
    });
    const plane = new THREE.Mesh(planeGeo, planeMat);
    plane.rotation.x = -Math.PI / 2;
    plane.receiveShadow = true;
    plane.name = 'UvEditorGround';
    this.groundGroup.add(plane);

    const gridHelper = new THREE.GridHelper(size, size, '#525459', '#3a3c40');
    gridHelper.position.y = 0.01;
    const gridMat = gridHelper.material;
    if (Array.isArray(gridMat)) {
      for (const m of gridMat) {
        m.transparent = true;
        m.opacity = 0.18;
      }
      this.groundDisposables.push(...gridMat);
    } else {
      gridMat.transparent = true;
      gridMat.opacity = 0.18;
      this.groundDisposables.push(gridMat);
    }
    this.groundGroup.add(gridHelper);
    this.groundDisposables.push(texture, planeGeo, planeMat, gridHelper.geometry);
  }

  private buildPaintedTerrainGround(map: MapDefinition): void {
    if (!this.groundGroup) {
      return;
    }
    const totalSize = map.playableSize + map.ground.outerMargin * 2;
    const texture = createPaintedTerrainTexture(map);
    const planeGeo = new THREE.PlaneGeometry(totalSize, totalSize, 1, 1);
    const planeMat = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.96,
      metalness: 0.0,
    });
    const plane = new THREE.Mesh(planeGeo, planeMat);
    plane.rotation.x = -Math.PI / 2;
    plane.receiveShadow = true;
    plane.name = `TerrainGround_${map.id}`;
    this.groundGroup.add(plane);

    const gridHelper = new THREE.GridHelper(
      map.playableSize,
      map.playableSize,
      '#ffffff',
      '#e5e7eb'
    );
    gridHelper.position.y = 0.015;
    gridHelper.visible = false;
    gridHelper.name = 'TerrainBuildGridOverlay';
    const gridMat = gridHelper.material;
    if (Array.isArray(gridMat)) {
      for (const m of gridMat) {
        m.transparent = true;
        m.opacity = 0.14;
      }
      this.groundDisposables.push(...gridMat);
    } else {
      gridMat.transparent = true;
      gridMat.opacity = 0.14;
      this.groundDisposables.push(gridMat);
    }
    this.buildGridOverlay = gridHelper;
    this.groundGroup.add(gridHelper);
    this.groundDisposables.push(texture, planeGeo, planeMat, gridHelper.geometry);
  }

  private rebuildInstancedObjects(
    map: MapDefinition,
    liveResources: readonly ResourceNodeSnapshot[] | undefined
  ): void {
    this.clearObjects();
    this.portcullisGates = [];
    if (!this.objectsGroup) {
      return;
    }
    const grouped = new Map<string, InstanceTransform[]>();
    const push = (objectId: string, t: InstanceTransform): void => {
      let list = grouped.get(objectId);
      if (!list) {
        list = [];
        grouped.set(objectId, list);
      }
      list.push(t);
    };

    for (const prop of map.props) {
      if (prop.objectId === 'td_spawn_gateway') {
        const loaded = this.getLoadedAsset('td_spawn_gateway');
        if (loaded) {
          const cloned = loaded.scene.clone(true);
          cloned.name = `SpawnGateway_${prop.id}`;
          cloned.position.set(prop.x, prop.y ?? 0, prop.z);
          cloned.rotation.y = prop.rotationY;
          cloned.scale.setScalar(prop.scale);
          const gate = cloned.getObjectByName('Portcullis_Gate');
          if (gate) {
            this.portcullisGates.push({ mesh: gate, baseY: gate.position.y });
          }
          this.objectsGroup.add(cloned);
          continue;
        }
      }
      push(prop.objectId, {
        x: prop.x,
        y: prop.y ?? 0,
        z: prop.z,
        rotationY: prop.rotationY,
        scale: prop.scale,
      });
    }

    const resources = this.resolveMapOwnedResources(map, liveResources);
    for (const res of resources) {
      const def = getMapObjectDefinition(res.objectId);
      const activeObjectId =
        res.remaining <= 0 && def?.depletedObjectId ? def.depletedObjectId : res.objectId;
      push(activeObjectId, {
        x: res.x,
        y: 0,
        z: res.z,
        rotationY: res.rotationY,
        scale: res.scale,
      });
    }

    const dummy = new THREE.Object3D();
    let batchCount = 0;

    for (const [objectId, transforms] of grouped.entries()) {
      if (transforms.length === 0) {
        continue;
      }
      const def = getMapObjectDefinition(objectId);
      const assetKey = def?.assetKey ?? objectId;
      const loaded = this.getLoadedAsset(assetKey);
      let parts: InstancedMeshPart[];

      if (loaded) {
        const extracted = extractAssetInstancedParts(loaded.scene);
        parts = extracted.parts;
        this.objectDisposables.push(...extracted.ownedGeometries);
      } else {
        parts = createMapObjectFallbackParts(objectId);
        for (const p of parts) {
          this.objectDisposables.push(p.geometry, p.material);
        }
      }

      const crystalSpec = def?.shaderEffects?.crystalSpinGlow;
      let crystalPivotForHalo: THREE.Vector3 | null = null;

      for (let p = 0; p < parts.length; p += 1) {
        const part = parts[p];
        let material = part.material;
        const matName = material.name || '';
        const windSpec = def?.shaderEffects?.windFlutter;
        const pulseSpec = def?.shaderEffects?.emissivePulse;
        let isSelfLuminousCrystal = false;

        if (crystalSpec && matName.includes(crystalSpec.materialNameContains)) {
          const crystalHandle = createCrystalSpinMaterial(crystalSpec, part.geometry);
          material = crystalHandle.material;
          this.shaderTimeUniforms.push(crystalHandle.uTime);
          this.objectDisposables.push(crystalHandle.material);
          crystalPivotForHalo = crystalHandle.pivot;
          isSelfLuminousCrystal = true;
        } else {
          if (windSpec && matName.includes(windSpec.materialNameContains)) {
            material = part.material.clone();
            const handle = applyBannerWindShader(material, windSpec);
            this.shaderTimeUniforms.push(handle.uTime);
            this.objectDisposables.push(material);
          }

          if (
            pulseSpec &&
            matName.includes(pulseSpec.materialNameContains) &&
            material instanceof THREE.MeshStandardMaterial
          ) {
            const pulseMat =
              material === part.material ? material.clone() : material;
            if (pulseMat !== material) {
              this.objectDisposables.push(pulseMat);
            }
            pulseMat.emissiveIntensity = pulseSpec.baseIntensity;
            const pulseHandle = applyEmissivePulseShader(pulseMat, pulseSpec);
            this.shaderTimeUniforms.push(pulseHandle.uTime);
            material = pulseMat;
          }
        }

        const mesh = new THREE.InstancedMesh(part.geometry, material, transforms.length);
        mesh.name = `MapBatch_${objectId}_${p}`;
        mesh.castShadow = isSelfLuminousCrystal ? false : (def?.castShadow ?? false);
        mesh.receiveShadow = isSelfLuminousCrystal ? false : (def?.receiveShadow ?? true);
        mesh.frustumCulled = true;

        for (let i = 0; i < transforms.length; i += 1) {
          const t = transforms[i];
          dummy.position.set(t.x, t.y, t.z);
          dummy.rotation.set(0, t.rotationY, 0);
          dummy.scale.setScalar(t.scale);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere?.();
        this.objectsGroup.add(mesh);
        this.objectDisposables.push(mesh);
        batchCount += 1;
      }

      if (crystalSpec && crystalPivotForHalo) {
        const haloBatch = createCrystalLightHaloBatch(
          crystalSpec,
          crystalPivotForHalo,
          transforms
        );
        if (haloBatch.meshCount > 0) {
          haloBatch.group.name = `MapCrystalHalo_${objectId}`;
          this.objectsGroup.add(haloBatch.group);
          this.shaderTimeUniforms.push(haloBatch.uTime);
          this.objectDisposables.push(haloBatch);
          batchCount += haloBatch.meshCount;
        }
      }
    }

    this.stats = {
      mapPropCount: map.props.length,
      resourceCount: resources.length,
      instancedBatchCount: batchCount,
    };
  }
}
