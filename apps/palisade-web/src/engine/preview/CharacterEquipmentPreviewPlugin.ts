import type {
  EquipmentSlotId,
  ModelInstanceOverrides,
} from '@average.dev/palisade-shared';
import { assetManager, type PalisadeAssetManager } from '../../assets/AssetManager';
import type { InstantiatedModelAsset } from '../../assets/AssetTypes';
import { CharacterEquipmentController } from '../character/CharacterEquipmentController';
import type { ModelPreviewContext, ModelPreviewPlugin } from './ModelPreviewEngine';

export type CharacterLoadoutState = Readonly<Partial<Record<EquipmentSlotId, string | null>>>;

export interface CharacterEquipmentPreviewPluginOptions {
  manager?: PalisadeAssetManager;
  getOverrides?: () => ModelInstanceOverrides | undefined;
}

/**
 * ModelPreviewPlugin bridging CharacterEquipmentController onto ModelPreviewEngine.
 * Swaps hair, facial hair, rigid socket weapons/gear, and shared-skeleton armor live
 * without reloading the base character or interrupting running animations.
 */
export class CharacterEquipmentPreviewPlugin implements ModelPreviewPlugin {
  readonly id = 'character-equipment';

  private readonly manager: PalisadeAssetManager;
  private readonly getOverrides: () => ModelInstanceOverrides | undefined;
  private controller: CharacterEquipmentController | null = null;
  private desiredLoadout: CharacterLoadoutState = {};
  private readonly slotVersions = new Map<EquipmentSlotId, number>();
  private disposed = false;

  constructor(options: CharacterEquipmentPreviewPluginOptions = {}) {
    this.manager = options.manager ?? assetManager;
    this.getOverrides = options.getOverrides ?? (() => undefined);
  }

  onAttach(ctx: ModelPreviewContext): void {
    this.attachToInstance(ctx.getActiveInstance());
  }

  onAssetSet(instance: InstantiatedModelAsset | null): void {
    this.attachToInstance(instance);
  }

  onTick(_dtSeconds: number, ctx: ModelPreviewContext): void {
    if (!this.controller || this.disposed) {
      return;
    }
    const anim = ctx.getAnimationController();
    const state = anim?.getState();
    if (state?.activeClip === 'Attack_Bow_Shot' && state.isPlaying && anim) {
      this.controller.updateBowDraw(anim.getActiveProgress(), true);
    } else {
      this.controller.updateBowDraw(0, false);
    }
  }

  onDispose(): void {
    this.disposed = true;
    this.controller?.dispose();
    this.controller = null;
    this.slotVersions.clear();
  }

  setLoadout(nextLoadout: CharacterLoadoutState): void {
    this.desiredLoadout = { ...nextLoadout };
    if (!this.controller) {
      return;
    }
    const allSlots = new Set<EquipmentSlotId>([
      ...(Object.keys(this.controller.getEquippedSlots()) as EquipmentSlotId[]),
      ...(Object.keys(this.desiredLoadout) as EquipmentSlotId[]),
    ]);
    for (const slot of allSlots) {
      const targetKey = this.desiredLoadout[slot] ?? null;
      const currentKey = this.controller.getEquippedAssetKey(slot);
      if (targetKey === currentKey) {
        continue;
      }
      void this.syncSlot(slot, targetKey);
    }
  }

  refreshOverrides(): void {
    this.controller?.applyOverrides(this.getOverrides());
  }

  private attachToInstance(instance: InstantiatedModelAsset | null): void {
    this.controller?.dispose();
    this.controller = null;
    this.slotVersions.clear();
    if (!instance || this.disposed) {
      return;
    }
    this.controller = new CharacterEquipmentController(instance.root, instance.key);
    for (const [slot, assetKey] of Object.entries(this.desiredLoadout) as Array<
      [EquipmentSlotId, string | null | undefined]
    >) {
      if (assetKey) {
        void this.syncSlot(slot, assetKey);
      }
    }
  }

  private async syncSlot(
    slot: EquipmentSlotId,
    assetKey: string | null
  ): Promise<void> {
    const version = (this.slotVersions.get(slot) ?? 0) + 1;
    this.slotVersions.set(slot, version);

    if (!assetKey) {
      this.controller?.setSlot(slot, null);
      return;
    }

    const activeController = this.controller;
    if (!activeController || this.disposed) {
      return;
    }

    try {
      await this.manager.loadAsset(assetKey);
      if (
        this.disposed ||
        this.controller !== activeController ||
        this.slotVersions.get(slot) !== version
      ) {
        return;
      }
      const instance = this.manager.instantiateAsset(assetKey, this.getOverrides());
      if (!instance) {
        return;
      }
      activeController.setSlot(slot, instance, this.getOverrides());
    } catch {
      // Missing/failed optional test item fails gracefully without breaking viewer.
      if (
        !this.disposed &&
        this.controller === activeController &&
        this.slotVersions.get(slot) === version
      ) {
        activeController.setSlot(slot, null);
      }
    }
  }
}
