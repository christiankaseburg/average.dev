import * as THREE from 'three';
import {
  getMapDefinition,
  type MapEnvironmentSpec,
} from '@average.dev/palisade-shared';
import { AmbientMotesSystem } from '../shaders/AmbientMotesSystem';
import {
  CloudVoidBackdrop,
  type CloudVoidBackdropOptions,
} from '../shaders/CloudVoidBackdrop';
import type { AppliedGraphicsSettings } from '../core/GraphicsConfig';
import type {
  SceneContext,
  SceneLayer,
  WorldRenderState,
  WorldStateKey,
} from '../core/SceneLayer';

export interface EnvironmentLayerOptions {
  backgroundColor?: string;
  fogColor?: string;
  groundLightColor?: string;
  lockOptions?: boolean;
}

const DEFAULT_BACKGROUND_COLOR = '#18191b';
const DEFAULT_FOG_COLOR = '#18191b';
const DEFAULT_GROUND_LIGHT_COLOR = '#2a2c30';
const FOLLOW_SHADOW_HALF_EXTENT = 22;
const FOLLOW_SHADOW_MAP_SIZE = 1024;
const STATIC_SHADOW_HALF_EXTENT = 22;
const STATIC_SHADOW_MAP_SIZE = 1024;

/**
 * Sets up sky backdrop, distance fog, and a balanced three-point lighting rig
 * that adapts dynamically to the active MapDefinition and keeps crisp shadows
 * across large 80×80–128×128 maps via texel-snapped player-centered shadow tracking.
 */
export class EnvironmentLayer implements SceneLayer {
  readonly id = 'environment';
  readonly subscribedStates = ['mapId'] as const;

  private readonly backgroundColor: string;
  private readonly fogColor: string;
  private readonly groundLightColor: string;
  private readonly lockOptions: boolean;

  private scene: THREE.Scene | null = null;
  private hemiLight: THREE.HemisphereLight | null = null;
  private sunLight: THREE.DirectionalLight | null = null;
  private rimLight: THREE.DirectionalLight | null = null;
  private cloudBackdrop: CloudVoidBackdrop | null = null;
  private ambientMotes: AmbientMotesSystem | null = null;
  private lights: THREE.Light[] = [];
  private activeMapId = '';
  private useFollowShadows = false;
  private shadowsEnabled = true;
  private shadowQualitySize: number | null = null;
  private followShadowHalfExtent = FOLLOW_SHADOW_HALF_EXTENT;
  private lastSnappedSunX = Number.NaN;
  private lastSnappedSunZ = Number.NaN;
  private sunOffset = new THREE.Vector3(18, 28, 16);

  constructor(options: EnvironmentLayerOptions = {}) {
    this.backgroundColor = options.backgroundColor ?? DEFAULT_BACKGROUND_COLOR;
    this.fogColor = options.fogColor ?? DEFAULT_FOG_COLOR;
    this.groundLightColor = options.groundLightColor ?? DEFAULT_GROUND_LIGHT_COLOR;
    this.lockOptions = Boolean(options.lockOptions);
  }

  init({ scene }: SceneContext): void {
    this.scene = scene;
    scene.background = new THREE.Color(this.backgroundColor);
    scene.fog = new THREE.Fog(this.fogColor, 38, 92);

    const hemiLight = new THREE.HemisphereLight('#f4efe6', this.groundLightColor, 1.1);
    hemiLight.position.set(0, 28, 0);

    const sunLight = new THREE.DirectionalLight('#fff5de', 1.45);
    sunLight.position.copy(this.sunOffset);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(STATIC_SHADOW_MAP_SIZE, STATIC_SHADOW_MAP_SIZE);
    sunLight.shadow.camera.near = 4;
    sunLight.shadow.camera.far = 75;
    sunLight.shadow.camera.left = -STATIC_SHADOW_HALF_EXTENT;
    sunLight.shadow.camera.right = STATIC_SHADOW_HALF_EXTENT;
    sunLight.shadow.camera.top = STATIC_SHADOW_HALF_EXTENT;
    sunLight.shadow.camera.bottom = -STATIC_SHADOW_HALF_EXTENT;
    sunLight.shadow.bias = -0.0004;
    sunLight.shadow.normalBias = 0.035;

    const rimLight = new THREE.DirectionalLight('#7ea8be', 0.45);
    rimLight.position.set(-16, 12, -18);

    this.hemiLight = hemiLight;
    this.sunLight = sunLight;
    this.rimLight = rimLight;
    this.lights = [hemiLight, sunLight, rimLight];
    for (const light of this.lights) {
      scene.add(light);
    }
    scene.add(sunLight.target);
  }

  onStateChange(changed: ReadonlySet<WorldStateKey>, state: WorldRenderState): void {
    if (!this.scene || this.lockOptions || !changed.has('mapId') || !state.mapId) {
      return;
    }
    if (state.mapId === this.activeMapId) {
      return;
    }
    const map = getMapDefinition(state.mapId);
    if (!map) {
      return;
    }
    this.activeMapId = map.id;
    this.applyEnvironmentSpec(map.environment, map.playableSize);
    this.syncCloudBackdrop(
      map.ground.skyBackdrop === 'mediterranean_cloud_void',
      map.environment.sunPosition,
      {
        deckRadiusMeters: map.voidFall?.deckRadiusMeters ?? map.ground.deckTexture?.radiusMeters,
        cloudShadowStrength: map.environment.atmosphere?.cloudShadowStrength,
        distanceShadowTint: map.environment.atmosphere?.distanceShadowTint,
      }
    );
    this.syncAmbientMotes(map.environment.atmosphere?.ambientMotes);
  }

  onTick(dtSeconds: number, state: WorldRenderState): void {
    this.cloudBackdrop?.update(dtSeconds);
    this.ambientMotes?.update(dtSeconds);
    if (!this.useFollowShadows || !this.shadowsEnabled || !this.sunLight) {
      return;
    }
    const local = state.players.find((p) => p.isLocal);
    if (!local) {
      return;
    }
    const activeMapSize = Math.max(
      1,
      this.sunLight.shadow.mapSize.x || FOLLOW_SHADOW_MAP_SIZE
    );
    const texelSize = (this.followShadowHalfExtent * 2) / activeMapSize;
    const snappedX = Math.round(local.x / texelSize) * texelSize;
    const snappedZ = Math.round(local.z / texelSize) * texelSize;
    if (snappedX === this.lastSnappedSunX && snappedZ === this.lastSnappedSunZ) {
      return;
    }
    this.lastSnappedSunX = snappedX;
    this.lastSnappedSunZ = snappedZ;
    this.sunLight.target.position.set(snappedX, 0, snappedZ);
    this.sunLight.target.updateMatrixWorld();
    this.sunLight.position.set(
      snappedX + this.sunOffset.x,
      this.sunOffset.y,
      snappedZ + this.sunOffset.z
    );
  }

  onGraphicsSettingsChanged(settings: AppliedGraphicsSettings): void {
    this.setShadowOptions(settings.shadowsEnabled, settings.shadowMapSize);
  }

  getActiveMapId(): string {
    return this.activeMapId;
  }

  isFollowShadowActive(): boolean {
    return this.useFollowShadows;
  }

  setShadowOptions(enabled: boolean, mapSize?: number): void {
    this.shadowsEnabled = enabled;
    if (typeof mapSize === 'number' && Number.isFinite(mapSize)) {
      this.shadowQualitySize = mapSize;
    }
    if (!this.sunLight) {
      return;
    }
    this.sunLight.castShadow = enabled;
    const targetSize =
      this.shadowQualitySize ??
      (this.useFollowShadows ? FOLLOW_SHADOW_MAP_SIZE : STATIC_SHADOW_MAP_SIZE);
    if (this.sunLight.shadow.mapSize.x !== targetSize) {
      this.sunLight.shadow.mapSize.set(targetSize, targetSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
  }

  dispose(): void {
    this.disposeCloudBackdrop();
    this.disposeAmbientMotes();
    if (this.scene) {
      if (this.sunLight) {
        this.scene.remove(this.sunLight.target);
      }
      for (const light of this.lights) {
        this.scene.remove(light);
        light.dispose?.();
      }
      this.scene.fog = null;
    }
    this.lastSnappedSunX = Number.NaN;
    this.lastSnappedSunZ = Number.NaN;
    this.lights = [];
    this.hemiLight = null;
    this.sunLight = null;
    this.rimLight = null;
    this.scene = null;
  }

  private applyEnvironmentSpec(spec: MapEnvironmentSpec, playableSize: number): void {
    if (!this.scene || !this.hemiLight || !this.sunLight || !this.rimLight) {
      return;
    }
    this.scene.background = new THREE.Color(spec.backgroundColor);
    this.scene.fog = new THREE.Fog(spec.fogColor, spec.fogNear, spec.fogFar);

    this.hemiLight.color.set(spec.skyLightColor);
    this.hemiLight.groundColor.set(spec.groundLightColor);

    this.sunOffset.set(spec.sunPosition[0], spec.sunPosition[1], spec.sunPosition[2]);
    this.sunLight.color.set(spec.sunColor);
    this.sunLight.intensity = spec.sunIntensity;
    this.sunLight.castShadow = this.shadowsEnabled;
    this.sunLight.position.copy(this.sunOffset);
    this.sunLight.target.position.set(0, 0, 0);
    this.sunLight.target.updateMatrixWorld();
    this.lastSnappedSunX = Number.NaN;
    this.lastSnappedSunZ = Number.NaN;

    this.useFollowShadows = playableSize > 32;
    const defaultHalf = this.useFollowShadows
      ? FOLLOW_SHADOW_HALF_EXTENT
      : Math.min(STATIC_SHADOW_HALF_EXTENT, 16.5);
    const half = spec.atmosphere?.shadowFrustumHalfExtent ?? defaultHalf;
    this.followShadowHalfExtent = half;
    const mapSize =
      this.shadowQualitySize ??
      (this.useFollowShadows ? FOLLOW_SHADOW_MAP_SIZE : STATIC_SHADOW_MAP_SIZE);
    if (this.sunLight.shadow.mapSize.x !== mapSize) {
      this.sunLight.shadow.mapSize.set(mapSize, mapSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
    this.sunLight.shadow.camera.left = -half;
    this.sunLight.shadow.camera.right = half;
    this.sunLight.shadow.camera.top = half;
    this.sunLight.shadow.camera.bottom = -half;
    this.sunLight.shadow.camera.far = Math.max(95, playableSize * 1.4);
    this.sunLight.shadow.camera.updateProjectionMatrix();

    this.rimLight.color.set(spec.rimColor);
    this.rimLight.intensity = spec.rimIntensity;
  }

  private syncCloudBackdrop(
    enabled: boolean,
    sunPosition: readonly [number, number, number],
    options: CloudVoidBackdropOptions = {}
  ): void {
    this.disposeCloudBackdrop();
    if (!enabled || !this.scene) {
      return;
    }
    const backdrop = new CloudVoidBackdrop(sunPosition, options);
    this.cloudBackdrop = backdrop;
    this.scene.add(backdrop.group);
  }

  private disposeCloudBackdrop(): void {
    if (!this.cloudBackdrop) {
      return;
    }
    this.scene?.remove(this.cloudBackdrop.group);
    this.cloudBackdrop.dispose();
    this.cloudBackdrop = null;
  }

  private syncAmbientMotes(
    spec: MapEnvironmentSpec['atmosphere'] extends undefined
      ? never
      : NonNullable<MapEnvironmentSpec['atmosphere']>['ambientMotes']
  ): void {
    this.disposeAmbientMotes();
    if (!spec || spec.count <= 0 || !this.scene) {
      return;
    }
    const motes = new AmbientMotesSystem(spec);
    this.ambientMotes = motes;
    this.scene.add(motes.points);
  }

  private disposeAmbientMotes(): void {
    if (!this.ambientMotes) {
      return;
    }
    this.scene?.remove(this.ambientMotes.points);
    this.ambientMotes.dispose();
    this.ambientMotes = null;
  }
}
