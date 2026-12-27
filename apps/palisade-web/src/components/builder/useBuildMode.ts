import {
  computeWallLinePlacements,
  evaluateSinglePlacement,
  type EvaluatedPlacement,
  type StructureDefinition,
  type StructurePlacementInput,
  type StructureSnapshot,
} from '@average.dev/palisade-shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PalisadeEngine } from '../../engine/core/PalisadeEngine';

export interface UseBuildModeOptions {
  catalog: readonly StructureDefinition[];
  structures: readonly StructureSnapshot[];
  engine: PalisadeEngine | null;
  enabled?: boolean;
  onPlaceStructures: (placements: StructurePlacementInput[]) => void;
}

interface GroundPoint {
  x: number;
  z: number;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/**
 * Reusable build mode controller shared by multiplayer Game rooms and Developer Studio Playground.
 * Manages B/R/Esc hotkeys, grid-snapped hover/drag previews, camera drag lock-out,
 * and emits validated StructurePlacementInput batches on pointer release.
 */
export function useBuildMode({
  catalog,
  structures,
  engine,
  enabled = true,
  onPlaceStructures,
}: UseBuildModeOptions) {
  const [isBuildMode, setIsBuildMode] = useState(false);
  const [selectedStructureId, setSelectedStructureId] = useState<string | null>(null);
  const [rotationIndex, setRotationIndex] = useState(0);

  const cursorGroundRef = useRef<GroundPoint | null>(null);
  const dragStartRef = useRef<GroundPoint | null>(null);
  const lastEvaluatedRef = useRef<EvaluatedPlacement[]>([]);
  const structuresRef = useRef(structures);
  const onPlaceRef = useRef(onPlaceStructures);
  structuresRef.current = structures;
  onPlaceRef.current = onPlaceStructures;

  const catalogMap = useMemo(() => {
    const map = new Map<string, StructureDefinition>();
    for (const def of catalog) {
      map.set(def.id, def);
    }
    return map;
  }, [catalog]);

  const resolveDefinition = useCallback(
    (id: string): StructureDefinition | undefined => catalogMap.get(id),
    [catalogMap]
  );

  const selectedStructure = useMemo(() => {
    if (!isBuildMode || !selectedStructureId) {
      return null;
    }
    return catalogMap.get(selectedStructureId) ?? null;
  }, [catalogMap, isBuildMode, selectedStructureId]);

  const rotationY = rotationIndex * (Math.PI / 2);
  const rotationDeg = (rotationIndex % 4) * 90;

  const updatePreview = useCallback(() => {
    if (!engine) {
      return;
    }
    const cursor = cursorGroundRef.current;
    if (!isBuildMode || !selectedStructure || !cursor) {
      lastEvaluatedRef.current = [];
      engine.setBuildPreview(null);
      return;
    }

    const dragStart = dragStartRef.current;
    const isLineDrag = Boolean(dragStart && selectedStructure.placementMode === 'line');
    const evaluated = isLineDrag && dragStart
      ? computeWallLinePlacements(
          selectedStructure,
          dragStart,
          cursor,
          rotationY,
          structuresRef.current,
          undefined,
          resolveDefinition
        )
      : [
          evaluateSinglePlacement(
            selectedStructure,
            cursor.x,
            cursor.z,
            rotationY,
            structuresRef.current,
            undefined,
            resolveDefinition
          ),
        ];

    lastEvaluatedRef.current = evaluated;
    engine.setBuildPreview({
      active: true,
      structure: selectedStructure,
      placements: evaluated.map(({ x, z, rotationY: rot, isValid }) => ({
        x,
        z,
        rotationY: rot,
        isValid,
      })),
    });
  }, [engine, isBuildMode, resolveDefinition, rotationY, selectedStructure]);

  const exitBuildMode = useCallback(() => {
    dragStartRef.current = null;
    lastEvaluatedRef.current = [];
    setIsBuildMode(false);
    engine?.setBuildPreview(null);
  }, [engine]);

  const toggleBuildMode = useCallback(() => {
    if (!enabled) {
      return;
    }
    setIsBuildMode((prev) => {
      if (prev) {
        dragStartRef.current = null;
        lastEvaluatedRef.current = [];
        return false;
      }
      setSelectedStructureId((currentId) =>
        currentId && catalogMap.has(currentId) ? currentId : (catalog[0]?.id ?? null)
      );
      return true;
    });
  }, [catalog, catalogMap, enabled]);

  const selectStructure = useCallback(
    (id: string | null) => {
      dragStartRef.current = null;
      if (id && !catalogMap.has(id)) {
        return;
      }
      setSelectedStructureId(id);
    },
    [catalogMap]
  );

  const rotate = useCallback(() => {
    setRotationIndex((prev) => (prev + 1) % 4);
  }, []);

  // Release active pointer lock on placement entry and keep wireframe preview synced.
  useEffect(() => {
    if (!engine) {
      return;
    }
    const placementArmed = enabled && isBuildMode && Boolean(selectedStructure);
    if (!placementArmed) {
      dragStartRef.current = null;
      lastEvaluatedRef.current = [];
      engine.setBuildPreview(null);
      return;
    }
    engine.exitPointerLock();
    updatePreview();
  }, [enabled, engine, isBuildMode, selectedStructure, updatePreview]);

  // Recompute preview when structures change (e.g. after placement or remote sync).
  useEffect(() => {
    if (enabled && isBuildMode && selectedStructure && cursorGroundRef.current) {
      updatePreview();
    }
  }, [enabled, isBuildMode, selectedStructure, structures, updatePreview]);

  // Exit build mode cleanly if disabled (e.g. disconnected).
  useEffect(() => {
    if (!enabled && isBuildMode) {
      exitBuildMode();
    }
  }, [enabled, exitBuildMode, isBuildMode]);

  // Global hotkeys: B toggle, R rotate, Esc cancel drag / exit build mode.
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') {
      return;
    }

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.repeat || isEditableTarget(event.target)) {
        return;
      }
      if (event.code === 'KeyB') {
        toggleBuildMode();
        return;
      }
      if (!isBuildMode) {
        return;
      }
      if (event.code === 'KeyR') {
        rotate();
        return;
      }
      if (event.code === 'Escape') {
        if (dragStartRef.current) {
          dragStartRef.current = null;
          updatePreview();
        } else {
          exitBuildMode();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, exitBuildMode, isBuildMode, rotate, toggleBuildMode, updatePreview]);

  // Capture-phase interception on the viewport container keeps left-click placement decoupled from CameraRig/OrbitControls.
  useEffect(() => {
    if (!enabled || !isBuildMode || !engine || typeof window === 'undefined') {
      return;
    }
    const canvas = engine.getCanvasElement();
    if (!canvas) {
      return;
    }
    const container = engine.getContainerElement();

    const onPointerMove = (event: PointerEvent): void => {
      const ground = engine.screenToGroundPoint(event.clientX, event.clientY);
      if (!ground) {
        return;
      }
      cursorGroundRef.current = ground;
      updatePreview();
    };

    const onPointerDownCapture = (event: PointerEvent): void => {
      if (event.target !== canvas) {
        return;
      }
      if (event.button === 2) {
        if (dragStartRef.current) {
          event.stopPropagation();
          dragStartRef.current = null;
          updatePreview();
        } else {
          exitBuildMode();
        }
        return;
      }

      if (event.button !== 0 || !selectedStructure) {
        return;
      }
      // Stop left-click in capture phase before it reaches <canvas> (CameraRig / OrbitControls).
      event.stopPropagation();
      const ground = engine.screenToGroundPoint(event.clientX, event.clientY);
      if (!ground) {
        return;
      }
      cursorGroundRef.current = ground;
      dragStartRef.current = ground;
      updatePreview();
    };

    const onClickCapture = (event: MouseEvent): void => {
      if (event.target === canvas && selectedStructure) {
        event.stopPropagation();
      }
    };

    const onPointerUp = (event: PointerEvent): void => {
      if (event.button !== 0 || !dragStartRef.current) {
        return;
      }
      const ground = engine.screenToGroundPoint(event.clientX, event.clientY);
      if (ground) {
        cursorGroundRef.current = ground;
      }
      updatePreview();
      dragStartRef.current = null;

      const validPlacements: StructurePlacementInput[] = lastEvaluatedRef.current
        .filter((item) => item.isValid)
        .map(({ structureId, x, z, rotationY: rot }) => ({
          structureId,
          x,
          z,
          rotationY: rot,
        }));

      if (validPlacements.length > 0) {
        onPlaceRef.current(validPlacements);
      }
    };

    const onContextMenu = (event: MouseEvent): void => {
      event.preventDefault();
    };

    container.addEventListener('pointerdown', onPointerDownCapture, { capture: true });
    container.addEventListener('click', onClickCapture, { capture: true });
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('pointerup', onPointerUp);

    return () => {
      container.removeEventListener('pointerdown', onPointerDownCapture, { capture: true });
      container.removeEventListener('click', onClickCapture, { capture: true });
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [enabled, engine, exitBuildMode, isBuildMode, selectedStructure, updatePreview]);

  return {
    isBuildMode,
    selectedStructureId,
    selectedStructure,
    rotationY,
    rotationDeg,
    resolveDefinition,
    toggleBuildMode,
    exitBuildMode,
    selectStructure,
    rotate,
  };
}
