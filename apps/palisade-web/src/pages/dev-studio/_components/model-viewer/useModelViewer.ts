import type {
  AssetDefinition,
  ModelInstanceOverrides,
} from '@average.dev/palisade-shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { assetManager, type PalisadeAssetManager } from '../../../../assets/AssetManager';
import type { AnimationClipSummary } from '../../../../engine/animation/ModelAnimationController';
import type {
  ModelMetadata,
  ModelPreviewEngine,
} from '../../../../engine/preview/ModelPreviewEngine';

export interface UseModelViewerOptions {
  assets: readonly AssetDefinition[];
  initialAssetKey?: string;
  autoPlayClip?: string;
  manager?: PalisadeAssetManager;
  getAssetOverrides?: (assetKey: string) => ModelInstanceOverrides | undefined;
}

export type ModelViewerStatus = 'loading' | 'ready' | 'error';

/**
 * Category-agnostic hook backing Developer Studio model viewer tools.
 * Connects only to the selected model(s) requested by the view, discovers available
 * glTF animation clips, and drives Start / Stop / Loop controls on ModelPreviewEngine.
 */
export function useModelViewer({
  assets,
  initialAssetKey,
  autoPlayClip,
  manager = assetManager,
  getAssetOverrides,
}: UseModelViewerOptions) {
  const defaultKey = initialAssetKey ?? assets[0]?.key ?? '';
  const [selectedAssetKey, setSelectedAssetKey] = useState(defaultKey);
  const [status, setStatus] = useState<ModelViewerStatus>(
    defaultKey ? 'loading' : 'ready'
  );
  const [error, setError] = useState('');
  const [availableClips, setAvailableClips] = useState<AnimationClipSummary[]>([]);
  const [modelMetadata, setModelMetadata] = useState<ModelMetadata | null>(null);
  const [selectedClip, setSelectedClip] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLooping, setIsLooping] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);
  const [engine, setEngine] = useState<ModelPreviewEngine | null>(null);

  const engineRef = useRef<ModelPreviewEngine | null>(null);
  const isLoopingRef = useRef(isLooping);
  isLoopingRef.current = isLooping;
  const getAssetOverridesRef = useRef(getAssetOverrides);
  getAssetOverridesRef.current = getAssetOverrides;

  const selectedAsset = useMemo(
    () => assets.find((item) => item.key === selectedAssetKey) ?? assets[0] ?? null,
    [assets, selectedAssetKey]
  );

  const attachEngine = useCallback((nextEngine: ModelPreviewEngine | null) => {
    engineRef.current = nextEngine;
    setEngine(nextEngine);
  }, []);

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
    if (!selectedAssetKey) {
      setStatus('ready');
      setError('');
      setAvailableClips([]);
      setModelMetadata(null);
      setSelectedClip(null);
      setIsPlaying(false);
      engineRef.current?.setAsset(null);
      return;
    }

    let cancelled = false;
    setStatus('loading');
    setError('');

    const load = async (): Promise<void> => {
      try {
        await manager.loadAsset(selectedAssetKey);
        if (cancelled) {
          return;
        }
        const activeEngine = engineRef.current;
        if (!activeEngine) {
          setStatus('ready');
          return;
        }
        const overrides = getAssetOverridesRef.current?.(selectedAssetKey);
        const instance = manager.instantiateAsset(selectedAssetKey, overrides);
        if (!instance) {
          throw new Error(`Unable to instantiate asset "${selectedAssetKey}".`);
        }
        activeEngine.setAsset(instance, selectedAsset?.preview);
        const snap = activeEngine.getSnapshot();
        setAvailableClips(snap.availableClips);
        setModelMetadata(snap.metadata ?? null);
        setStatus('ready');

        const preferred =
          (autoPlayClip &&
            snap.availableClips.find(
              (clip) => clip.name.toLowerCase() === autoPlayClip.toLowerCase()
            )?.name) ??
          snap.availableClips[0]?.name ??
          null;

        if (preferred) {
          setSelectedClip(preferred);
          activeEngine.playClip(preferred, isLoopingRef.current, true);
        } else {
          setSelectedClip(null);
          setIsPlaying(false);
        }
      } catch (err: unknown) {
        if (cancelled) {
          return;
        }
        setStatus('error');
        setError(
          err instanceof Error ? err.message : 'Unable to load selected 3D model.'
        );
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [autoPlayClip, engine, manager, reloadToken, selectedAsset, selectedAssetKey]);

  const selectAsset = useCallback((key: string) => {
    setSelectedAssetKey(key);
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
    engineRef.current?.stop();
  }, []);

  const toggleLoop = useCallback(() => {
    const next = !isLoopingRef.current;
    setIsLooping(next);
    engineRef.current?.setLoop(next);
  }, []);

  const resetCamera = useCallback(() => {
    engineRef.current?.resetCamera();
  }, []);

  const retry = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  return {
    assets,
    selectedAsset,
    selectedAssetKey,
    status,
    error,
    availableClips,
    modelMetadata,
    selectedClip,
    isPlaying,
    isLooping,
    attachEngine,
    selectAsset,
    selectClip,
    play,
    stop,
    toggleLoop,
    resetCamera,
    retry,
  };
}
