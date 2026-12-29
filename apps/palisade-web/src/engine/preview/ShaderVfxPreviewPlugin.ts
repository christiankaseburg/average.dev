import * as THREE from 'three';
import {
  createShaderVfxInstance,
  type ShaderVfxInstance,
  type ShaderVfxSpawnParams,
} from '../shaders/ShaderVfxRegistry';
import type { ModelPreviewContext, ModelPreviewPlugin } from './ModelPreviewEngine';

/**
 * Lightweight ModelPreviewPlugin allowing Developer Studio NPC Viewer to trigger
 * live custom GLSL Boss Special Attack shader effects directly on the preview pedestal.
 */
export class ShaderVfxPreviewPlugin implements ModelPreviewPlugin {
  readonly id = 'shader-vfx-preview';
  private root: THREE.Group | null = null;
  private readonly active: ShaderVfxInstance[] = [];

  onAttach(ctx: ModelPreviewContext): void {
    const root = new THREE.Group();
    root.name = 'PreviewShaderVfx';
    this.root = root;
    ctx.scene.add(root);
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
  }

  onTick(dtSeconds: number): void {
    for (let i = this.active.length - 1; i >= 0; i -= 1) {
      const fx = this.active[i];
      if (!fx.update(dtSeconds)) {
        this.root?.remove(fx.group);
        fx.dispose();
        this.active.splice(i, 1);
      }
    }
  }

  onDispose(ctx: ModelPreviewContext): void {
    this.clearEffects();
    if (this.root) {
      ctx.scene.remove(this.root);
    }
    this.root = null;
  }
}
