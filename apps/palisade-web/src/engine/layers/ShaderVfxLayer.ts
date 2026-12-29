import * as THREE from 'three';
import type { EngineEvent } from '../core/EngineActions';
import type { SceneContext, SceneLayer } from '../core/SceneLayer';
import {
  createShaderVfxInstance,
  type ShaderVfxInstance,
  type ShaderVfxSpawnParams,
} from '../shaders/bossShaders';

/**
 * Renders transient custom GLSL shader special effects (such as Boss seismic slam
 * ground telegraphs and molten shockwaves) in response to `evt:npc:special_attack`.
 */
export class ShaderVfxLayer implements SceneLayer {
  readonly id = 'shader-vfx';
  readonly subscribedEvents = ['evt:npc:special_attack'] as const;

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
    if (event.type !== 'evt:npc:special_attack') {
      return;
    }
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
