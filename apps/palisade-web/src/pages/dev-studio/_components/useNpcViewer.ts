import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_CHARACTER_ASSET_KEY,
  NPC_ASSETS,
  getNpcArchetypeByAssetKey,
  type AssetDefinition,
  type NpcArchetypeDefinition,
} from '@average.dev/palisade-shared';
import { assetManager, type PalisadeAssetManager } from '../../../assets/AssetManager';
import type { AnimationClipSummary } from '../../../engine/animation/ModelAnimationController';
import type {
  ModelMetadata,
  ModelPreviewEngine,
} from '../../../engine/preview/ModelPreviewEngine';
import {
  ScaleReferencePlugin,
  type MeasuredBoundsSize,
  type ScaleReferenceMode,
} from '../../../engine/preview/ScaleReferencePlugin';
import { ShaderVfxPreviewPlugin } from '../../../engine/preview/ShaderVfxPreviewPlugin';
import type { ModelViewerStatus } from './model-viewer/useModelViewer';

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
  manager?: PalisadeAssetManager;
}

/**
 * Hook backing Developer Studio's NPC Viewer (`/dev-studio/npc-viewer`).
 * Loads rigged NPC GLBs from `NPC_ASSETS`, pairs them with `NPC_ARCHETYPE_REGISTRY`
 * stats, compares scale against the 1.70m Hero, and previews live Boss GLSL shader VFX.
 */
export function useNpcViewer({
  assets = NPC_ASSETS,
  initialAssetKey,
  initialScaleReferenceMode = 'hero',
  manager = assetManager,
}: UseNpcViewerOptions = {}) {
  const defaultKey = initialAssetKey ?? assets[0]?.key ?? '';
  const [selectedAssetKey, setSelectedAssetKey] = useState(defaultKey);
  const [scaleReferenceMode, setScaleReferenceMode] = useState<ScaleReferenceMode>(
    initialScaleReferenceMode
  );
  const [measuredDimensions, setMeasuredDimensions] =
    useState<MeasuredBoundsSize | null>(null);
  const [status, setStatus] = useState<ModelViewerStatus>('loading');
  const [error, setError] = useState('');
  const [availableClips, setAvailableClips] = useState<AnimationClipSummary[]>([]);
  const [modelMetadata, setModelMetadata] = useState<ModelMetadata | null>(null);
  const [selectedClip, setSelectedClip] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLooping, setIsLooping] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);
  const [engine, setEngine] = useState<ModelPreviewEngine | null>(null);

  const engineRef = useRef<ModelPreviewEngine | null>(null);
  const scalePluginRef = useRef<ScaleReferencePlugin | null>(null);
  const shaderPluginRef = useRef<ShaderVfxPreviewPlugin | null>(null);
  const isLoopingRef = useRef(isLooping);
  isLoopingRef.current = isLooping;

  const selectedAsset = useMemo(
    () => assets.find((item) => item.key === selectedAssetKey) ?? assets[0] ?? null,
    [assets, selectedAssetKey]
  );

  const selectedArchetype = useMemo<NpcArchetypeDefinition | null>(
    () =>
      selectedAsset ? getNpcArchetypeByAssetKey(selectedAsset.key) ?? null : null,
    [selectedAsset]
  );

  const attachEngine = useCallback((nextEngine: ModelPreviewEngine | null) => {
    engineRef.current = nextEngine;
    setEngine(nextEngine);
  }, []);

  useEffect(() => {
    if (!engine) {
      scalePluginRef.current = null;
      shaderPluginRef.current = null;
      return;
    }
    const scalePlugin = new ScaleReferencePlugin({
      mode: scaleReferenceMode,
      footprint: { widthCells: 1, depthCells: 1 },
      instantiateAsset: (key) => manager.instantiateAsset(key),
      onBoundsMeasured: (nextSize) => {
        setMeasuredDimensions((prev) => {
          if (!nextSize) {
            return prev === null ? prev : null;
          }
          if (
            prev &&
            Math.abs(prev.width - nextSize.width) < 0.001 &&
            Math.abs(prev.height - nextSize.height) < 0.001 &&
            Math.abs(prev.depth - nextSize.depth) < 0.001
          ) {
            return prev;
          }
          return nextSize;
        });
      },
    });
    const shaderPlugin = new ShaderVfxPreviewPlugin();
    scalePluginRef.current = scalePlugin;
    shaderPluginRef.current = shaderPlugin;
    engine.setPreviewPlugins([scalePlugin, shaderPlugin]);
    return () => {
      scalePluginRef.current = null;
      shaderPluginRef.current = null;
      engine.setPreviewPlugins([]);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, manager]);

  useEffect(() => {
    scalePluginRef.current?.setMode(scaleReferenceMode);
  }, [scaleReferenceMode]);

  useEffect(() => {
    if (!engine || scaleReferenceMode === 'off' || scaleReferenceMode === 'ruler') {
      return;
    }
    const neededKeys =
      scaleReferenceMode === 'hero_and_fence'
        ? [DEFAULT_CHARACTER_ASSET_KEY, 'wood_wall_straight']
        : [DEFAULT_CHARACTER_ASSET_KEY];
    let cancelled = false;
    void Promise.allSettled(neededKeys.map((key) => manager.loadAsset(key))).then(() => {
      if (!cancelled) {
        scalePluginRef.current?.refreshReferences();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [engine, manager, scaleReferenceMode]);

  useEffect(() => {
    if (!engine) {
      return;
    }
    return engine.subscribe(() => {
      const snap = engine.getSnapshot();
      setAvailableClips(snap.availableClips);
      setModelMetadata(snap.metadata ?? null);
      setIsPlaying(snap.isPlaying);
      if (snap.activeClip) {
        setSelectedClip(snap.activeClip);
      }
      setIsLooping(snap.loop);
    });
  }, [engine]);

  useEffect(() => {
    if (!selectedAsset || !engine) {
      return;
    }
    let cancelled = false;
    setStatus('loading');
    setError('');

    const load = async (): Promise<void> => {
      try {
        await manager.loadAsset(selectedAsset.key);
        if (cancelled) {
          return;
        }
        const activeEngine = engineRef.current;
        if (!activeEngine) {
          return;
        }
        const instance = manager.instantiateAsset(selectedAsset.key);
        if (!instance) {
          throw new Error(`Unable to instantiate NPC asset "${selectedAsset.key}".`);
        }
        activeEngine.setAsset(instance, selectedAsset.preview);
        const snap = activeEngine.getSnapshot();
        setModelMetadata(snap.metadata ?? null);
        setAvailableClips(snap.availableClips);
        const idleClip =
          snap.availableClips.find((c) => c.name.toLowerCase() === 'idle')?.name ??
          snap.availableClips[0]?.name ??
          null;
        setSelectedClip(idleClip);
        if (idleClip) {
          activeEngine.playClip(idleClip, true, true);
        }
        setStatus('ready');
      } catch (err: unknown) {
        if (cancelled) {
          return;
        }
        setStatus('error');
        setError(err instanceof Error ? err.message : 'Unable to load NPC model.');
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [engine, manager, reloadToken, selectedAsset]);

  const selectAsset = useCallback((key: string) => {
    setSelectedAssetKey(key);
  }, []);

  const selectScaleReferenceMode = useCallback((mode: ScaleReferenceMode) => {
    setScaleReferenceMode(mode);
  }, []);

  const selectClip = useCallback((clipName: string) => {
    setSelectedClip(clipName);
    engineRef.current?.playClip(clipName, isLoopingRef.current, true);
  }, []);

  const play = useCallback(() => {
    const targetClip = selectedClip ?? availableClips[0]?.name ?? null;
    if (!targetClip) {
      return;
    }
    setSelectedClip(targetClip);
    engineRef.current?.playClip(targetClip, isLoopingRef.current, true);
  }, [availableClips, selectedClip]);

  const stop = useCallback(() => {
    shaderPluginRef.current?.clearEffects();
    engineRef.current?.stop();
  }, []);

  const toggleLoop = useCallback(() => {
    const next = !isLoopingRef.current;
    setIsLooping(next);
    engineRef.current?.setLoop(next);
  }, []);

  const triggerSpecialAttackPreview = useCallback(() => {
    const spec = selectedArchetype?.specialAttack;
    if (!spec) {
      return;
    }
    engineRef.current?.playSequence([{ clipName: spec.clipName }], 'Idle');
    shaderPluginRef.current?.triggerEffect({
      effectId: spec.shaderEffectId,
      x: 0,
      y: 0.02,
      z: 0,
      radiusMeters: Math.min(3.5, spec.radiusMeters * 0.65),
      windupSeconds: spec.windupSeconds,
      durationSeconds: spec.durationSeconds,
      colorPrimary: spec.colorPrimary,
      colorSecondary: spec.colorSecondary,
    });
  }, [selectedArchetype]);

  const resetCamera = useCallback(() => {
    engineRef.current?.resetCamera();
  }, []);

  const retry = useCallback(() => {
    setReloadToken((t) => t + 1);
  }, []);

  return {
    assets,
    selectedAsset,
    selectedAssetKey,
    selectedArchetype,
    scaleReferenceMode,
    measuredDimensions,
    status,
    error,
    availableClips,
    modelMetadata,
    selectedClip,
    isPlaying,
    isLooping,
    attachEngine,
    selectAsset,
    selectScaleReferenceMode,
    selectClip,
    play,
    stop,
    toggleLoop,
    triggerSpecialAttackPreview,
    resetCamera,
    retry,
  };
}
