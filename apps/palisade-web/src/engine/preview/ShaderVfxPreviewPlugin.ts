import * as THREE from 'three';
import {
  createShaderVfxInstance,
  prewarmShaderVfx,
  type DynamicVfxLightState,
  type ShaderVfxInstance,
  type ShaderVfxSpawnParams,
} from '../shaders/ShaderVfxRegistry';
import type { ModelPreviewContext, ModelPreviewPlugin } from './ModelPreviewEngine';

/**
 * Lightweight ModelPreviewPlugin allowing Developer Studio viewers to trigger
 * live custom GLSL shader effects directly on the preview pedestal with a permanent
 * pooled PointLight and up-front shader prewarming.
 */
export class ShaderVfxPreviewPlugin implements ModelPreviewPlugin {
  readonly id = 'shader-vfx-preview';
  private root: THREE.Group | null = null;
  private pooledLight: THREE.PointLight | null = null;
  private readonly active: ShaderVfxInstance[] = [];

  onAttach(ctx: ModelPreviewContext): void {
    const root = new THREE.Group();
    root.name = 'PreviewShaderVfx';
    const pooledLight = new THREE.PointLight('#ffb347', 0, 16, 2);
    pooledLight.name = 'PreviewShaderVfxPooledPointLight';
    pooledLight.position.set(0, -100, 0);
    root.add(pooledLight);
    this.pooledLight = pooledLight;
    this.root = root;
    ctx.scene.add(root);
    prewarmShaderVfx(ctx.renderer, ctx.scene, ctx.camera);
  }

  onAssetSet(): void {
    this.clearEffects();
  }

  triggerEffect(params: ShaderVfxSpawnParams): void {
    if (!this.root) {
      return;
    }
    this.clearEffects();
    const instance = createShaderVfxInstance(params);
    this.root.add(instance.group);
    this.active.push(instance);
  }

  clearEffects(): void {
    for (const fx of this.active) {
      this.root?.remove(fx.group);
      fx.dispose();
    }
    this.active.length = 0;
    if (this.pooledLight) {
      this.pooledLight.intensity = 0;
    }
  }

  onTick(dtSeconds: number): void {
    let brightest: DynamicVfxLightState | null = null;
    for (let i = this.active.length - 1; i >= 0; i -= 1) {
      const fx = this.active[i];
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

  onDispose(ctx: ModelPreviewContext): void {
    this.clearEffects();
    if (this.pooledLight) {
      this.root?.remove(this.pooledLight);
      this.pooledLight.dispose?.();
      this.pooledLight = null;
    }
    if (this.root) {
      ctx.scene.remove(this.root);
    }
    this.root = null;
  }
}
