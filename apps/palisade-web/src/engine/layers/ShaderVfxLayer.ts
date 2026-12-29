import * as THREE from 'three';
import { getProjectileDefinition } from '@average.dev/palisade-shared';
import type { EngineEvent } from '../core/EngineActions';
import type { SceneContext, SceneLayer } from '../core/SceneLayer';
import {
  createShaderVfxInstance,
  type ShaderVfxInstance,
  type ShaderVfxSpawnParams,
} from '../shaders/ShaderVfxRegistry';

/**
 * Renders transient custom GLSL shader special effects (Boss seismic slams,
 * Fire Arrow bursts, Arcane Orb bursts) in response to combat/projectile events.
 */
export class ShaderVfxLayer implements SceneLayer {
  readonly id = 'shader-vfx';
  readonly subscribedEvents = [
    'evt:npc:special_attack',
    'evt:projectile:impact',
    'evt:combat:hit',
  ] as const;

  private scene: THREE.Scene | null = null;
  private root: THREE.Group | null = null;
  private readonly active: ShaderVfxInstance[] = [];

  init({ scene }: SceneContext): void {
    this.scene = scene;
    const root = new THREE.Group();
    root.name = 'ShaderVfxLayer';
    this.root = root;
    scene.add(root);
  }

  onEvent(event: EngineEvent): void {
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

    if (event.type === 'evt:projectile:impact') {
      this.spawnProjectileImpactEffect(
        event.payload.definitionId,
        event.payload.hitX,
        event.payload.hitY,
        event.payload.hitZ
      );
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

  onTick(dtSeconds: number): void {
    if (this.active.length === 0) {
      return;
    }
    for (let i = this.active.length - 1; i >= 0; i -= 1) {
      const fx = this.active[i];
      if (!fx.update(dtSeconds)) {
        this.root?.remove(fx.group);
        fx.dispose();
        this.active.splice(i, 1);
      }
    }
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
    if (this.scene && this.root) {
      this.scene.remove(this.root);
    }
    this.root = null;
    this.scene = null;
  }
}
