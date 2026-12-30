import * as THREE from 'three';
import { getMapDefinition, getProjectileDefinition } from '@average.dev/palisade-shared';
import type { EngineEvent } from '../core/EngineActions';
import type {
  SceneContext,
  SceneLayer,
  WorldRenderState,
  WorldStateKey,
} from '../core/SceneLayer';
import {
  createShaderVfxInstance,
  prewarmShaderVfx,
  type DynamicVfxLightState,
  type ShaderVfxInstance,
  type ShaderVfxSpawnParams,
} from '../shaders/ShaderVfxRegistry';

/**
 * Renders transient custom GLSL shader special effects (Boss seismic slams,
 * Fire Arrow bursts, Arcane Orb bursts) in response to combat/projectile events.
 */
export class ShaderVfxLayer implements SceneLayer {
  readonly id = 'shader-vfx';
  readonly subscribedStates = ['mapId'] as const;
  readonly subscribedEvents = [
    'evt:npc:attack',
    'evt:npc:special_attack',
    'evt:npc:buff_pulse',
    'evt:npc:hazard_zone',
    'evt:player:skill_cast',
    'evt:player:skill_launch',
    'evt:player:skill_impact',
    'evt:player:footstep',
    'evt:projectile:impact',
    'evt:combat:hit',
    'evt:structure:upgraded',
    'evt:structure:attack',
  ] as const;

  private scene: THREE.Scene | null = null;
  private root: THREE.Group | null = null;
  private pooledLight: THREE.PointLight | null = null;
  private footstepDustColor = '#d4c9b4';
  private readonly active: ShaderVfxInstance[] = [];

  init({ scene, camera, renderer }: SceneContext): void {
    this.scene = scene;
    const root = new THREE.Group();
    root.name = 'ShaderVfxLayer';
    // Permanent pooled light keeps NUM_POINT_LIGHTS constant so VFX never trigger full-scene shader recompiles.
    const pooledLight = new THREE.PointLight('#ffb347', 0, 16, 2);
    pooledLight.name = 'ShaderVfxPooledPointLight';
    pooledLight.position.set(0, -100, 0);
    root.add(pooledLight);
    this.pooledLight = pooledLight;
    this.root = root;
    scene.add(root);
    prewarmShaderVfx(renderer, scene, camera);
  }

  onStateChange(changed: ReadonlySet<WorldStateKey>, state: WorldRenderState): void {
    if (!changed.has('mapId') || !state.mapId) {
      return;
    }
    const map = getMapDefinition(state.mapId);
    this.footstepDustColor = map?.environment.surfaceFootsteps?.dustColor ?? '#d4c9b4';
  }

  onEvent(event: EngineEvent): void {
    if (event.type === 'evt:player:footstep') {
      if (this.active.length > 28) {
        return;
      }
      const isLanding = event.payload.intensity === 'land';
      this.spawnEffect({
        effectId: 'footstep_dust',
        x: event.payload.x,
        y: Math.max(0, event.payload.y),
        z: event.payload.z,
        radiusMeters: isLanding ? 0.9 : 0.45,
        windupSeconds: 0.01,
        durationSeconds: isLanding ? 0.48 : 0.34,
        colorPrimary: this.footstepDustColor,
      });
      return;
    }
    if (event.type === 'evt:npc:attack') {
      const p = event.payload;
      if (p.effectId && Number.isFinite(p.x) && Number.isFinite(p.z)) {
        this.spawnEffect({
          effectId: p.effectId,
          x: p.x as number,
          y: Math.max(0.05, p.y ?? 0.05),
          z: p.z as number,
          aimYaw: p.aimYaw,
          radiusMeters: p.radiusMeters ?? 1.6,
          windupSeconds: 0.04,
          durationSeconds: p.durationSeconds ?? 0.65,
          colorPrimary: p.colorPrimary,
          colorSecondary: p.colorSecondary,
        });
      }
      return;
    }

    if (event.type === 'evt:npc:special_attack') {
      const p = event.payload;
      this.spawnEffect({
        effectId: p.effectId,
        x: p.x,
        y: p.y,
        z: p.z,
        radiusMeters: p.radiusMeters,
        windupSeconds: p.windupSeconds,
        durationSeconds: p.durationSeconds,
        colorPrimary: p.colorPrimary,
        colorSecondary: p.colorSecondary,
      });
      return;
    }

    if (event.type === 'evt:player:skill_cast') {
      const p = event.payload;
      this.spawnEffect({
        effectId: p.effectId,
        sessionId: p.sessionId,
        x: p.originX,
        y: Math.max(0, p.originY - 0.5),
        z: p.originZ,
        targetX: p.targetX,
        targetY: Math.max(0, p.targetY),
        targetZ: p.targetZ,
        aimYaw: p.aimYaw,
        launchOffsetSeconds: p.launchOffsetSeconds,
        radiusMeters: p.impactRadiusMeters,
        windupSeconds: p.launchOffsetSeconds,
        durationSeconds: p.castDurationSeconds,
        colorPrimary: p.colorPrimary,
        colorSecondary: p.colorSecondary,
      });
      return;
    }

    if (event.type === 'evt:player:skill_launch') {
      const p = event.payload;
      for (const fx of this.active) {
        if (fx.sessionId === p.sessionId && fx.onSkillLaunch) {
          fx.onSkillLaunch(p);
        }
      }
      return;
    }

    if (event.type === 'evt:player:skill_impact') {
      const p = event.payload;
      this.spawnEffect({
        effectId: p.effectId,
        x: p.hitX,
        y: Math.max(0, p.hitY),
        z: p.hitZ,
        radiusMeters: p.radiusMeters,
        windupSeconds: 0.05,
        durationSeconds: 4.0,
        colorPrimary: p.colorPrimary,
        colorSecondary: p.colorSecondary,
      });
      return;
    }

    if (event.type === 'evt:projectile:impact') {
      this.spawnProjectileImpactEffect(
        event.payload.definitionId,
        event.payload.hitX,
        event.payload.hitY,
        event.payload.hitZ
      );
      return;
    }

    if (event.type === 'evt:npc:buff_pulse') {
      const p = event.payload;
      this.spawnEffect({
        effectId: p.effectId || 'mage_buff_aura',
        x: p.x,
        y: Math.max(0.05, p.y),
        z: p.z,
        radiusMeters: p.radiusMeters,
        windupSeconds: 0.08,
        durationSeconds: Math.min(2.2, p.durationSeconds),
      });
      return;
    }

    if (event.type === 'evt:npc:hazard_zone') {
      const p = event.payload;
      this.spawnEffect({
        effectId: p.effectId || 'poison_pool',
        x: p.x,
        y: Math.max(0.04, p.y),
        z: p.z,
        radiusMeters: p.radiusMeters,
        windupSeconds: 0.12,
        durationSeconds: p.durationSeconds,
      });
      return;
    }

    if (event.type === 'evt:structure:upgraded') {
      const p = event.payload;
      this.spawnEffect({
        effectId: 'structure_upgrade',
        x: p.x,
        y: 0.15,
        z: p.z,
        radiusMeters: 2.4,
        windupSeconds: 0.1,
        durationSeconds: 0.9,
      });
      return;
    }

    if (event.type === 'evt:structure:attack' && event.payload.fireVfxId) {
      const p = event.payload;
      const fireVfxId = p.fireVfxId;
      if (!fireVfxId) {
        return;
      }
      const isArcane = fireVfxId === 'arcane_tower_shot';
      this.spawnEffect({
        effectId: fireVfxId,
        x: p.muzzleX ?? p.x,
        y: p.muzzleHeightMeters,
        z: p.muzzleZ ?? p.z,
        targetX: p.targetX,
        targetY: p.targetY,
        targetZ: p.targetZ,
        aimYaw: p.aimYaw,
        radiusMeters: isArcane ? 1.85 : 1.15,
        windupSeconds: 0.02,
        durationSeconds: isArcane ? 0.38 : 0.28,
      });
      return;
    }

    if (event.type === 'evt:combat:hit' && event.payload.projectileDefinitionId) {
      this.spawnProjectileImpactEffect(
        event.payload.projectileDefinitionId,
        event.payload.hitX,
        event.payload.hitY,
        event.payload.hitZ
      );
    }
  }

  private spawnProjectileImpactEffect(
    definitionId: string,
    x: number,
    y: number,
    z: number
  ): void {
    const def = getProjectileDefinition(definitionId);
    const effectId = def?.visual.impactShaderEffectId;
    if (!effectId) {
      return;
    }
    this.spawnEffect({
      effectId,
      x,
      y: Math.max(0.05, y),
      z,
      radiusMeters: Math.max(0.85, def.physics.splashRadiusMeters || 0.9),
      windupSeconds: 0.02,
      durationSeconds: 0.42,
      colorPrimary: def.visual.primaryColor,
      colorSecondary: def.visual.emissiveColor,
    });
  }

  spawnEffect(params: ShaderVfxSpawnParams): void {
    if (!this.root) {
      return;
    }
    const instance = createShaderVfxInstance(params);
    this.root.add(instance.group);
    this.active.push(instance);
  }

  onTick(dtSeconds: number, state?: WorldRenderState): void {
    if (this.active.length === 0) {
      if (this.pooledLight && this.pooledLight.intensity > 0) {
        this.pooledLight.intensity = 0;
      }
      return;
    }
    let brightest: DynamicVfxLightState | null = null;
    for (let i = this.active.length - 1; i >= 0; i -= 1) {
      const fx = this.active[i];
      if (fx.sessionId && fx.updateAimYaw && state) {
        const caster = state.players.find((pl) => pl.sessionId === fx.sessionId);
        if (caster && typeof caster.rotationY === 'number') {
          fx.updateAimYaw(caster.rotationY);
        }
      }
      if (!fx.update(dtSeconds)) {
        this.root?.remove(fx.group);
        fx.dispose();
        this.active.splice(i, 1);
        continue;
      }
      const sample = fx.getDynamicLightState?.();
      if (sample && (!brightest || sample.intensity > brightest.intensity)) {
        brightest = sample;
      }
    }
    if (this.pooledLight) {
      if (brightest) {
        this.pooledLight.position.set(brightest.x, brightest.y, brightest.z);
        this.pooledLight.color.setHex(brightest.color);
        this.pooledLight.distance = brightest.distance;
        this.pooledLight.intensity = brightest.intensity;
      } else if (this.pooledLight.intensity > 0) {
        this.pooledLight.intensity = 0;
      }
    }
  }

  getPooledLight(): THREE.PointLight | null {
    return this.pooledLight;
  }

  getActiveEffectCount(): number {
    return this.active.length;
  }

  dispose(): void {
    for (const fx of this.active) {
      this.root?.remove(fx.group);
      fx.dispose();
    }
    this.active.length = 0;
    if (this.pooledLight) {
      this.root?.remove(this.pooledLight);
      this.pooledLight.dispose?.();
      this.pooledLight = null;
    }
    if (this.scene && this.root) {
      this.scene.remove(this.root);
    }
    this.root = null;
    this.scene = null;
  }
}
