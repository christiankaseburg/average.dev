import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  NPC_ASSETS,
  getNpcArchetypeByAssetKey,
  type AssetDefinition,
  type NpcArchetypeDefinition,
} from '@average.dev/palisade-shared';
import { assetManager, type AssetManager } from '../../../assets/AssetManager';
import { useModelViewer } from '../../../components/preview/useModelViewer';
import { useScaleReference } from '../../../components/preview/useScaleReference';
import type { ModelPreviewEngine } from '../../../engine/preview/ModelPreviewEngine';
import type { ScaleReferenceMode } from '../../../engine/preview/ScaleReferencePlugin';
import { ShaderVfxPreviewPlugin } from '../../../engine/preview/ShaderVfxPreviewPlugin';

export interface NpcScaleOption {
  mode: ScaleReferenceMode;
  label: string;
}

export const NPC_SCALE_REFERENCE_OPTIONS: readonly NpcScaleOption[] = [
  { mode: 'hero', label: 'Hero (1.7m)' },
  { mode: 'hero_and_fence', label: 'Hero + Fence' },
  { mode: 'ruler', label: 'Dimensions & Ruler' },
  { mode: 'off', label: 'Off' },
];

export interface UseNpcViewerOptions {
  assets?: readonly AssetDefinition[];
  initialAssetKey?: string;
  initialScaleReferenceMode?: ScaleReferenceMode;
  manager?: AssetManager;
}

/**
 * Hook backing Developer Studio's NPC Viewer (`/dev-studio/npc-viewer`).
 * Composes shared `useModelViewer` + `useScaleReference` and layers on
 * `NPC_ARCHETYPE_REGISTRY` stats plus live Boss GLSL shader VFX previews.
 */
export function useNpcViewer({
  assets = NPC_ASSETS,
  initialAssetKey,
  initialScaleReferenceMode = 'hero',
  manager = assetManager,
}: UseNpcViewerOptions = {}) {
  const [engine, setEngine] = useState<ModelPreviewEngine | null>(null);
  const [effectsEnabled, setEffectsEnabledState] = useState(true);
  const engineRef = useRef<ModelPreviewEngine | null>(null);
  const shaderPluginRef = useRef<ShaderVfxPreviewPlugin | null>(null);

  const viewer = useModelViewer({
    assets,
    initialAssetKey,
    autoPlayClip: 'Idle',
    manager,
  });
  const scaleRef = useScaleReference({
    initialMode: initialScaleReferenceMode,
    footprint: { widthCells: 1, depthCells: 1 },
    manager,
  });

  const selectedArchetype = useMemo<NpcArchetypeDefinition | null>(
    () =>
      viewer.selectedAsset
        ? (getNpcArchetypeByAssetKey(viewer.selectedAsset.key) ?? null)
        : null,
    [viewer.selectedAsset]
  );

  const attachEngine = useCallback(
    (nextEngine: ModelPreviewEngine | null) => {
      engineRef.current = nextEngine;
      setEngine(nextEngine);
      viewer.attachEngine(nextEngine);
    },
    [viewer]
  );

  useEffect(() => {
    if (!engine) {
      scaleRef.pluginRef.current = null;
      shaderPluginRef.current = null;
      return;
    }
    const scalePlugin = scaleRef.createPlugin();
    const shaderPlugin = new ShaderVfxPreviewPlugin();
    shaderPluginRef.current = shaderPlugin;
    engine.setPreviewPlugins([scalePlugin, shaderPlugin]);
    return () => {
      scaleRef.pluginRef.current = null;
      shaderPluginRef.current = null;
      engine.setPreviewPlugins([]);
    };
    // Attach once per engine instance; mode updates flow via useScaleReference.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, manager]);

  const stop = useCallback(() => {
    shaderPluginRef.current?.clearEffects();
    viewer.stop();
  }, [viewer]);

  const setEffectsEnabled = useCallback((next: boolean) => {
    setEffectsEnabledState(next);
    if (!next) {
      shaderPluginRef.current?.clearEffects();
    }
  }, []);

  const toggleEffectsEnabled = useCallback(() => {
    setEffectsEnabledState((prev) => {
      const next = !prev;
      if (!next) {
        shaderPluginRef.current?.clearEffects();
      }
      return next;
    });
  }, []);

  const triggerRegularAttackPreview = useCallback(() => {
    if (!selectedArchetype) {
      return;
    }
    const attackClip = selectedArchetype.animations.attack || 'Attack_1';
    engineRef.current?.playSequence([{ clipName: attackClip }], 'Idle');
    const fx = selectedArchetype.attackEffect;
    if (effectsEnabled && fx) {
      shaderPluginRef.current?.triggerEffect({
        effectId: fx.shaderEffectId,
        x: 0,
        y: 0.02,
        z: 0,
        aimYaw: 0,
        radiusMeters: fx.radiusMeters,
        windupSeconds: 0.04,
        durationSeconds: fx.durationSeconds,
        colorPrimary: fx.colorPrimary,
        colorSecondary: fx.colorSecondary,
      });
    }
  }, [effectsEnabled, selectedArchetype]);

  const triggerSpecialAttackPreview = useCallback(() => {
    const spec = selectedArchetype?.specialAttack;
    if (!spec) {
      return;
    }
    engineRef.current?.playSequence([{ clipName: spec.clipName }], 'Idle');
    if (effectsEnabled) {
      shaderPluginRef.current?.triggerEffect({
        effectId: spec.shaderEffectId,
        x: 0,
        y: 0.02,
        z: 0,
        radiusMeters: Math.min(3.8, spec.radiusMeters * 0.72),
        windupSeconds: spec.windupSeconds,
        durationSeconds: spec.durationSeconds,
        colorPrimary: spec.colorPrimary,
        colorSecondary: spec.colorSecondary,
      });
    }
  }, [effectsEnabled, selectedArchetype]);

  const triggerSupportAuraPreview = useCallback(() => {
    const aura = selectedArchetype?.combatTraits?.supportAura;
    if (!aura || !effectsEnabled) {
      return;
    }
    shaderPluginRef.current?.triggerEffect({
      effectId: aura.effectId,
      x: 0,
      y: 0.04,
      z: 0,
      radiusMeters: Math.min(3.6, aura.radiusMeters * 0.55),
      windupSeconds: 0.08,
      durationSeconds: Math.min(2.2, aura.durationSeconds),
    });
  }, [effectsEnabled, selectedArchetype]);

  const triggerHazardPoolPreview = useCallback(() => {
    const hazard = selectedArchetype?.combatTraits?.areaDenialHazard;
    if (!hazard || !effectsEnabled) {
      return;
    }
    shaderPluginRef.current?.triggerEffect({
      effectId: hazard.effectId,
      x: 0,
      y: 0.04,
      z: 0,
      radiusMeters: Math.min(3.2, hazard.radiusMeters),
      windupSeconds: 0.1,
      durationSeconds: Math.min(3.0, hazard.durationSeconds),
    });
  }, [effectsEnabled, selectedArchetype]);

  return {
    assets,
    selectedAsset: viewer.selectedAsset,
    selectedAssetKey: viewer.selectedAssetKey,
    selectedArchetype,
    effectsEnabled,
    scaleReferenceMode: scaleRef.scaleReferenceMode,
    measuredDimensions: scaleRef.measuredDimensions,
    status: viewer.status,
    error: viewer.error,
    availableClips: viewer.availableClips,
    modelMetadata: viewer.modelMetadata,
    selectedClip: viewer.selectedClip,
    isPlaying: viewer.isPlaying,
    isLooping: viewer.isLooping,
    attachEngine,
    selectAsset: viewer.selectAsset,
    setEffectsEnabled,
    toggleEffectsEnabled,
    selectScaleReferenceMode: scaleRef.setScaleReferenceMode,
    selectClip: viewer.selectClip,
    play: viewer.play,
    stop,
    toggleLoop: viewer.toggleLoop,
    triggerRegularAttackPreview,
    triggerSpecialAttackPreview,
    triggerSupportAuraPreview,
    triggerHazardPoolPreview,
    resetCamera: viewer.resetCamera,
    retry: viewer.retry,
  };
}
