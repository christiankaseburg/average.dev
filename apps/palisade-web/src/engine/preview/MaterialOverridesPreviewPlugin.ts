import type { ModelInstanceOverrides } from '@average.dev/palisade-shared';
import { applyModelOverrides } from '../../assets/modelOverrides';
import type { InstantiatedModelAsset } from '../../assets/AssetTypes';
import type { ModelPreviewContext, ModelPreviewPlugin } from './ModelPreviewEngine';

export type ModelOverridesResolver = (
  assetKey: string
) => ModelInstanceOverrides | undefined;

/**
 * Generic ModelPreviewPlugin that applies live ModelInstanceOverrides to the
 * previewed asset whenever an asset is attached or overrides update, without
 * reloading the GLB or introducing model-specific logic into ModelPreviewEngine.
 */
export class MaterialOverridesPreviewPlugin implements ModelPreviewPlugin {
  readonly id = 'material-overrides';

  private ctx: ModelPreviewContext | null = null;
  private resolver: ModelOverridesResolver;

  constructor(resolver: ModelOverridesResolver = () => undefined) {
    this.resolver = resolver;
  }

  onAttach(ctx: ModelPreviewContext): void {
    this.ctx = ctx;
    this.applyToInstance(ctx.getActiveInstance());
  }

  onAssetSet(instance: InstantiatedModelAsset | null, ctx: ModelPreviewContext): void {
    this.ctx = ctx;
    this.applyToInstance(instance);
  }

  onDispose(): void {
    this.ctx = null;
  }

  setOverridesResolver(resolver: ModelOverridesResolver): void {
    this.resolver = resolver;
    this.refresh();
  }

  refresh(): void {
    this.applyToInstance(this.ctx?.getActiveInstance() ?? null);
  }

  private applyToInstance(instance: InstantiatedModelAsset | null): void {
    if (!instance) {
      return;
    }
    applyModelOverrides(instance.root, this.resolver(instance.key));
  }
}
