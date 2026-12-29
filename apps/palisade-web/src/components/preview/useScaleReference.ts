import { DEFAULT_CHARACTER_ASSET_KEY } from '@average.dev/palisade-shared';
import { useEffect, useRef, useState } from 'react';
import { assetManager, type AssetManager } from '../../assets/AssetManager';
import {
  ScaleReferencePlugin,
  type MeasuredBoundsSize,
  type ScaleReferenceMode,
} from '../../engine/preview/ScaleReferencePlugin';

export interface ScaleFootprint {
  readonly widthCells: number;
  readonly depthCells: number;
}

export interface UseScaleReferenceOptions {
  initialMode?: ScaleReferenceMode;
  footprint?: ScaleFootprint;
  manager?: AssetManager;
}

/**
 * Reusable hook managing `ScaleReferencePlugin` state, deduplicated bounds
 * measurements, and lazy loading of the 1.70m Hero / 1.90m Fence reference assets.
 */
export function useScaleReference({
  initialMode = 'hero',
  footprint = { widthCells: 1, depthCells: 1 },
  manager = assetManager,
}: UseScaleReferenceOptions = {}) {
  const [scaleReferenceMode, setScaleReferenceMode] =
    useState<ScaleReferenceMode>(initialMode);
  const [measuredDimensions, setMeasuredDimensions] =
    useState<MeasuredBoundsSize | null>(null);
  const pluginRef = useRef<ScaleReferencePlugin | null>(null);

  const createPlugin = (overrideFootprint?: ScaleFootprint): ScaleReferencePlugin => {
    const plugin = new ScaleReferencePlugin({
      mode: scaleReferenceMode,
      footprint: overrideFootprint ?? footprint,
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
    pluginRef.current = plugin;
    return plugin;
  };

  useEffect(() => {
    pluginRef.current?.setMode(scaleReferenceMode);
  }, [scaleReferenceMode]);

  useEffect(() => {
    if (scaleReferenceMode === 'off' || scaleReferenceMode === 'ruler') {
      return;
    }
    const neededKeys =
      scaleReferenceMode === 'hero_and_fence'
        ? [DEFAULT_CHARACTER_ASSET_KEY, 'wood_wall_straight']
        : [DEFAULT_CHARACTER_ASSET_KEY];
    let cancelled = false;
    void Promise.allSettled(neededKeys.map((key) => manager.loadAsset(key))).then(() => {
      if (!cancelled) {
        pluginRef.current?.refreshReferences();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [manager, scaleReferenceMode]);

  return {
    scaleReferenceMode,
    setScaleReferenceMode,
    measuredDimensions,
    setMeasuredDimensions,
    pluginRef,
    createPlugin,
  };
}
