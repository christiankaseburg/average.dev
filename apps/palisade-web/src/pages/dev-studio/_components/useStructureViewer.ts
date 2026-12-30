import * as THREE from 'three';
import {
  ALL_STRUCTURES,
  getAssetDefinition,
  isAutoTilingWallDefinition,
  type AssetDefinition,
  type AssetPreviewConfig,
  type StructureDefinition,
  type WallConnectionProfile,
  type WallShapeKind,
} from '@average.dev/palisade-shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { assetManager, type AssetManager } from '../../../assets/AssetManager';
import type { InstantiatedModelAsset } from '../../../assets/AssetTypes';
import type { ModelViewerStatus } from '../../../components/preview/useModelViewer';
import { useScaleReference } from '../../../components/preview/useScaleReference';
import type { AnimationClipSummary } from '../../../engine/animation/ModelAnimationController';
import {
  createSolidStructureGroup,
  disposeObject3DResources,
  tryCreateStructureModelGroup,
} from '../../../engine/layers/structureMeshFactory';
import type {
  ModelMetadata,
  ModelPreviewEngine,
} from '../../../engine/preview/ModelPreviewEngine';
import {
  ObjectEffectsPreviewPlugin,
  describeStructureEffects,
} from '../../../engine/preview/ObjectEffectsPreviewPlugin';
import type { ScaleReferenceMode } from '../../../engine/preview/ScaleReferencePlugin';

export interface WallShapeOption {
  shape: WallShapeKind;
  label: string;
}

export interface ScaleReferenceOption {
  mode: ScaleReferenceMode;
  label: string;
}

export const SCALE_REFERENCE_OPTIONS: readonly ScaleReferenceOption[] = [
  { mode: 'hero_and_fence', label: 'Hero + Fence' },
  { mode: 'hero', label: 'Hero (1.7m)' },
  { mode: 'ruler', label: 'Dimensions & Ruler' },
  { mode: 'off', label: 'Off' },
];

export const WALL_SHAPE_OPTIONS: readonly WallShapeOption[] = [
  { shape: 'isolated', label: 'Isolated' },
  { shape: 'end', label: 'End' },
  { shape: 'straight', label: 'Straight' },
  { shape: 'corner', label: 'Corner' },
  { shape: 'tee', label: 'T-Junction' },
  { shape: 'cross', label: 'Cross' },
];

export interface UseStructureViewerOptions {
  structures?: readonly StructureDefinition[];
  initialStructureId?: string;
  initialScaleReferenceMode?: ScaleReferenceMode;
  manager?: AssetManager;
}

/**
 * Returns deduplicated GLB asset keys required to render a structure definition.
 * Returns an empty array for procedural primitive structures.
 */
export function getStructureAssetKeys(def: StructureDefinition): string[] {
  if (def.wallAssetKeys) {
    const keys = [
      def.wallAssetKeys.straight,
      def.wallAssetKeys.arm,
      def.wallAssetKeys.post,
    ].filter((key): key is string => Boolean(key));
    return Array.from(new Set(keys));
  }
  if (def.assetKey) {
    return [def.assetKey];
  }
  return [];
}

/**
 * Computes turntable camera framing and pedestal sizing for a structure definition,
 * honoring any preview metadata defined in the shared asset catalog.
 */
export function buildStructurePreviewConfig(def: StructureDefinition): AssetPreviewConfig {
  const assetPreview = def.assetKey ? getAssetDefinition(def.assetKey)?.preview : undefined;
  const maxDim = Math.max(def.dimensions.width, def.dimensions.height, def.dimensions.depth);
  const footprintRadius =
    Math.hypot(def.gridFootprint.widthCells, def.gridFootprint.depthCells) * 0.5;

  return {
    cameraDistance: assetPreview?.cameraDistance ?? Math.max(3.0, maxDim * 1.75),
    targetHeightRatio: assetPreview?.targetHeightRatio ?? 0.5,
    pedestalSize: assetPreview?.pedestalSize ?? Math.max(1.2, footprintRadius + 0.45),
    showFacingArrow: assetPreview?.showFacingArrow ?? true,
  };
}

/**
 * Maps a StructureDefinition to an AssetDefinition so StructureViewerTool can reuse
 * the shared ModelViewerPanel shell for both GLB and procedural structures.
 */
export function toStructureViewerAsset(def: StructureDefinition): AssetDefinition {
  return {
    key: def.id,
    category: 'structure',
    label: def.name,
    description: def.description,
    targetHeightMeters: def.dimensions.height,
    expectedAnimations: [],
    preloadInMatch: getStructureAssetKeys(def).length > 0,
    preview: buildStructurePreviewConfig(def),
  };
}

/**
 * Creates a zero-inset canonical wall connection profile for inspecting auto-tiling shapes.
 */
export function createPreviewWallProfile(shape: WallShapeKind): WallConnectionProfile {
  return {
    worldMask: 0,
    shape,
    visualRotationY: 0,
    worldInsets: { north: 0, east: 0, south: 0, west: 0 },
    localInsets: { north: 0, east: 0, south: 0, west: 0 },
  };
}

function wrapObjectAsAsset(
  id: string,
  root: THREE.Group,
  dispose: () => void,
  bytes?: number
): InstantiatedModelAsset {
  root.updateMatrixWorld(true);
  const boundingBox = new THREE.Box3().setFromObject(root);
  return {
    key: id,
    category: 'structure',
    root,
    clips: [],
    clipNames: [],
    boundingBox,
    bytes,
    dispose,
  };
}

function resolveModularWallBytes(
  def: StructureDefinition,
  wallShape: WallShapeKind,
  manager: AssetManager
): number | undefined {
  const keys = def.wallAssetKeys;
  if (!keys) {
    return undefined;
  }
  const usedKeys =
    wallShape === 'isolated' || wallShape === 'straight'
      ? [keys.straight]
      : [keys.post ?? keys.straight, keys.arm ?? keys.straight];
  const uniqueKeys = Array.from(new Set(usedKeys.filter(Boolean)));
  let total = 0;
  let foundAny = false;
  for (const key of uniqueKeys) {
    const assetBytes = manager.getLoadedAsset(key)?.bytes;
    if (typeof assetBytes === 'number' && Number.isFinite(assetBytes)) {
      total += assetBytes;
      foundAny = true;
    }
  }
  return foundAny ? total : undefined;
}

/**
 * Instantiates a previewable Three.js asset for any structure: modular GLB wall kit,
 * single GLB model (preserving any animation clips), or procedural primitive mesh.
 */
export function instantiateStructurePreview(
  def: StructureDefinition,
  wallShape: WallShapeKind,
  manager: AssetManager
): InstantiatedModelAsset {
  const wallProfile = isAutoTilingWallDefinition(def)
    ? createPreviewWallProfile(wallShape)
    : undefined;

  if (def.wallAssetKeys) {
    const assembled = tryCreateStructureModelGroup(def, wallProfile, (key) =>
      manager.instantiateAsset(key)
    );
    if (!assembled) {
      throw new Error(`Unable to assemble modular wall model for "${def.id}".`);
    }
    const bytes = resolveModularWallBytes(def, wallShape, manager);
    return wrapObjectAsAsset(def.id, assembled.group, assembled.dispose, bytes);
  }

  if (def.assetKey) {
    const instance = manager.instantiateAsset(def.assetKey);
    if (!instance) {
      throw new Error(`Unable to instantiate asset "${def.assetKey}".`);
    }
    return instance;
  }

  const group = createSolidStructureGroup(def, wallProfile);
  return wrapObjectAsAsset(def.id, group, () => disposeObject3DResources(group));
}

function syncEngineClips(
  activeEngine: ModelPreviewEngine,
  setAvailableClips: (clips: AnimationClipSummary[]) => void,
  setSelectedClip: (clip: string | null) => void,
  setIsPlaying: (playing: boolean) => void
): void {
  const snap = activeEngine.getSnapshot();
  setAvailableClips(snap.availableClips);
  const firstClip = snap.availableClips[0]?.name ?? null;
  setSelectedClip(firstClip);
  if (!firstClip) {
    setIsPlaying(false);
  }
}

/**
 * Hook backing the Developer Studio Structure Viewer tool.
 * Supports inspecting all structures (procedural primitives, single GLB models, and modular
 * wall kits), switching canonical wall auto-tiling shapes, and playing any future clips.
 */
export function useStructureViewer({
  structures = ALL_STRUCTURES,
  initialStructureId,
  initialScaleReferenceMode = 'hero_and_fence',
  manager = assetManager,
}: UseStructureViewerOptions = {}) {
  const defaultId = initialStructureId ?? structures[0]?.id ?? '';
  const [selectedStructureId, setSelectedStructureId] = useState(defaultId);
  const [wallShape, setWallShape] = useState<WallShapeKind>('isolated');
  const [effectsEnabled, setEffectsEnabled] = useState(true);
  const [gateOpen, setGateOpen] = useState(false);
  const {
    scaleReferenceMode,
    setScaleReferenceMode,
    measuredDimensions,
    setMeasuredDimensions,
    pluginRef: scalePluginRef,
    createPlugin: createScalePlugin,
  } = useScaleReference({
    initialMode: initialScaleReferenceMode,
    footprint: { widthCells: 1, depthCells: 1 },
    manager,
  });
  const [status, setStatus] = useState<ModelViewerStatus>('ready');
  const [error, setError] = useState('');
  const [availableClips, setAvailableClips] = useState<AnimationClipSummary[]>([]);
  const [modelMetadata, setModelMetadata] = useState<ModelMetadata | null>(null);
  const [selectedClip, setSelectedClip] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLooping, setIsLooping] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);
  const [engine, setEngine] = useState<ModelPreviewEngine | null>(null);

  const engineRef = useRef<ModelPreviewEngine | null>(null);
  const effectsPluginRef = useRef<ObjectEffectsPreviewPlugin | null>(null);
  const isLoopingRef = useRef(isLooping);
  isLoopingRef.current = isLooping;

  const assets = useMemo(
    () => structures.map((def) => toStructureViewerAsset(def)),
    [structures]
  );

  const selectedStructure = useMemo(
    () => structures.find((item) => item.id === selectedStructureId) ?? structures[0] ?? null,
    [structures, selectedStructureId]
  );

  const previewConfig = useMemo(
    () => (selectedStructure ? buildStructurePreviewConfig(selectedStructure) : undefined),
    [selectedStructure]
  );

  const isAutoTilingWall = isAutoTilingWallDefinition(selectedStructure ?? undefined);
  const hasInteractiveGate = Boolean(selectedStructure?.interaction);
  const supportedEffectLabels = useMemo(
    () => describeStructureEffects(selectedStructure),
    [selectedStructure]
  );

  const attachEngine = useCallback((nextEngine: ModelPreviewEngine | null) => {
    engineRef.current = nextEngine;
    setEngine(nextEngine);
  }, []);

  useEffect(() => {
    if (!engine) {
      scalePluginRef.current = null;
      effectsPluginRef.current = null;
      return;
    }
    const plugin = createScalePlugin(
      selectedStructure?.gridFootprint ?? { widthCells: 1, depthCells: 1 }
    );
    const effectsPlugin = new ObjectEffectsPreviewPlugin({
      initialEnabled: effectsEnabled,
    });
    effectsPlugin.setStructureDefinition(selectedStructure);
    effectsPluginRef.current = effectsPlugin;

    if (typeof engine.setPreviewPlugins === 'function') {
      engine.setPreviewPlugins([plugin, effectsPlugin]);
    } else {
      engine.setPreviewPlugin?.(plugin);
    }
    return () => {
      if (scalePluginRef.current === plugin) {
        scalePluginRef.current = null;
      }
      if (effectsPluginRef.current === effectsPlugin) {
        effectsPluginRef.current = null;
      }
      if (typeof engine.setPreviewPlugins === 'function') {
        engine.setPreviewPlugins([]);
      } else {
        engine.setPreviewPlugin?.(null);
      }
    };
    // Attach once per engine instance; subsequent mode/footprint changes update the plugin in place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, manager]);

  useEffect(() => {
    if (selectedStructure) {
      scalePluginRef.current?.setFootprint(selectedStructure.gridFootprint);
    }
    setGateOpen(false);
    effectsPluginRef.current?.setGateOpen(false);
    effectsPluginRef.current?.setStructureDefinition(selectedStructure);
  }, [scalePluginRef, selectedStructure]);

  useEffect(() => {
    effectsPluginRef.current?.setEnabled(effectsEnabled);
  }, [effectsEnabled]);

  useEffect(() => {
    effectsPluginRef.current?.setGateOpen(gateOpen);
  }, [gateOpen]);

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
    if (!selectedStructure) {
      setStatus('ready');
      setError('');
      setMeasuredDimensions(null);
      setModelMetadata(null);
      setAvailableClips([]);
      setSelectedClip(null);
      setIsPlaying(false);
      engineRef.current?.setAsset(null);
      return;
    }

    if (!engine) {
      return;
    }

    const assetKeys = getStructureAssetKeys(selectedStructure);
    if (assetKeys.length === 0) {
      const instance = instantiateStructurePreview(selectedStructure, wallShape, manager);
      engine.setAsset(instance, previewConfig);
      setModelMetadata(engine.getSnapshot().metadata ?? null);
      syncEngineClips(engine, setAvailableClips, setSelectedClip, setIsPlaying);
      setError('');
      setStatus('ready');
      return;
    }

    let cancelled = false;
    setStatus('loading');
    setError('');

    const load = async (): Promise<void> => {
      try {
        await Promise.all(assetKeys.map((key) => manager.loadAsset(key)));
        if (cancelled) {
          return;
        }
        const activeEngine = engineRef.current;
        if (!activeEngine) {
          return;
        }
        const instance = instantiateStructurePreview(selectedStructure, wallShape, manager);
        activeEngine.setAsset(instance, previewConfig);
        setModelMetadata(activeEngine.getSnapshot().metadata ?? null);
        syncEngineClips(activeEngine, setAvailableClips, setSelectedClip, setIsPlaying);
        setStatus('ready');
      } catch (err: unknown) {
        if (cancelled) {
          return;
        }
        setStatus('error');
        setError(
          err instanceof Error ? err.message : 'Unable to load selected structure model.'
        );
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [engine, manager, previewConfig, reloadToken, selectedStructure, wallShape]);

  const selectStructure = useCallback((id: string) => {
    setSelectedStructureId(id);
  }, []);

  const selectWallShape = useCallback((shape: WallShapeKind) => {
    setWallShape(shape);
  }, []);

  const selectScaleReferenceMode = useCallback((mode: ScaleReferenceMode) => {
    setScaleReferenceMode(mode);
  }, []);

  const toggleEffectsEnabled = useCallback(() => {
    setEffectsEnabled((prev) => !prev);
  }, []);

  const toggleGateOpen = useCallback(() => {
    setGateOpen((prev) => !prev);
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
    structures,
    assets,
    selectedStructure,
    selectedStructureId,
    isAutoTilingWall,
    wallShape,
    effectsEnabled,
    gateOpen,
    hasInteractiveGate,
    supportedEffectLabels,
    scaleReferenceMode,
    measuredDimensions,
    previewConfig,
    status,
    error,
    availableClips,
    modelMetadata,
    selectedClip,
    isPlaying,
    isLooping,
    attachEngine,
    selectStructure,
    selectWallShape,
    setEffectsEnabled,
    toggleEffectsEnabled,
    setGateOpen,
    toggleGateOpen,
    selectScaleReferenceMode,
    selectClip,
    play,
    stop,
    toggleLoop,
    resetCamera,
    retry,
  };
}
