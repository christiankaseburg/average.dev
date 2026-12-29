import {
  buildOccupiedCellMap,
  computeWallConnectionProfile,
  computeWallLinePlacements,
  evaluateSinglePlacement,
  getStructureDefinition,
  isAutoTilingWallDefinition,
  snapWorldToGrid,
  type EvaluatedPlacement,
  type GridCellRange,
  type OccupiedCellMap,
  type StructureDefinition,
  type StructureFootprintRef,
  type StructurePlacementInput,
  type StructureSnapshot,
} from '@average.dev/palisade-shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PalisadeEngine } from '../../engine/core/PalisadeEngine';

export interface UseBuildModeOptions {
  catalog: readonly StructureDefinition[];
  structures: readonly StructureSnapshot[];
  engine: PalisadeEngine | null;
  localSessionId?: string | null;
  mapSize?: number;
  blockedRanges?: readonly GridCellRange[];
  enabled?: boolean;
  onPlaceStructures: (placements: StructurePlacementInput[]) => void;
  onRemoveStructure?: (structureId: string) => void;
  onPlacementBlocked?: (reason: string) => void;
}

interface GroundPoint {
  x: number;
  z: number;
}

interface RightClickStart {
  x: number;
  y: number;
  structureId: string | null;
}

const RIGHT_CLICK_DRAG_THRESHOLD_PX = 5;

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/**
 * Reusable build mode controller shared by multiplayer Game rooms and Developer Studio Playground.
 * Manages B/R/Del/Esc hotkeys, grid-snapped hover/drag previews, placed-structure selection
 * and quick right-click removal, camera input suspension, and emits validated placement batches.
 */
export function useBuildMode({
  catalog,
  structures,
  engine,
  localSessionId = null,
  mapSize,
  blockedRanges,
  enabled = true,
  onPlaceStructures,
  onRemoveStructure,
  onPlacementBlocked,
}: UseBuildModeOptions) {
  const [isBuildMode, setIsBuildMode] = useState(false);
  const [selectedStructureId, setSelectedStructureId] = useState<string | null>(null);
  const [selectedPlacedStructureId, setSelectedPlacedStructureId] = useState<string | null>(
    null
  );
  const [rotationIndex, setRotationIndex] = useState(0);

  const cursorGroundRef = useRef<GroundPoint | null>(null);
  const dragStartRef = useRef<GroundPoint | null>(null);
  const rightClickStartRef = useRef<RightClickStart | null>(null);
  const lastEvaluatedRef = useRef<EvaluatedPlacement[]>([]);
  const lastPreviewKeyRef = useRef('');
  const hoveredStructureIdRef = useRef<string | null>(null);
  const isShiftHeldRef = useRef(false);
  const structuresRef = useRef(structures);
  const onPlaceRef = useRef(onPlaceStructures);
  const onRemoveRef = useRef(onRemoveStructure);
  const onPlacementBlockedRef = useRef(onPlacementBlocked);
  structuresRef.current = structures;
  onPlaceRef.current = onPlaceStructures;
  onRemoveRef.current = onRemoveStructure;
  onPlacementBlockedRef.current = onPlacementBlocked;

  const catalogMap = useMemo(() => {
    const map = new Map<string, StructureDefinition>();
    for (const def of catalog) {
      map.set(def.id, def);
    }
    return map;
  }, [catalog]);

  const resolveDefinition = useCallback(
    (id: string): StructureDefinition | undefined =>
      catalogMap.get(id) ?? getStructureDefinition(id),
    [catalogMap]
  );

  const selectedStructure = useMemo(() => {
    if (!isBuildMode || !selectedStructureId) {
      return null;
    }
    return catalogMap.get(selectedStructureId) ?? null;
  }, [catalogMap, isBuildMode, selectedStructureId]);

  const selectedPlacedStructure = useMemo(() => {
    if (!isBuildMode || !selectedPlacedStructureId) {
      return null;
    }
    return structures.find((item) => item.id === selectedPlacedStructureId) ?? null;
  }, [isBuildMode, selectedPlacedStructureId, structures]);

  const canDeleteSelectedStructure = Boolean(
    selectedPlacedStructure &&
      onRemoveStructure &&
      (!localSessionId || selectedPlacedStructure.ownerSessionId === localSessionId)
  );

  const rotationY = rotationIndex * (Math.PI / 2);
  const rotationDeg = (rotationIndex % 4) * 90;

  const clearHoveredStructure = useCallback(() => {
    if (hoveredStructureIdRef.current !== null) {
      hoveredStructureIdRef.current = null;
      engine?.dispatch({ type: 'build/structureHovered', structureId: null });
    }
  }, [engine]);

  const updatePreview = useCallback(() => {
    if (!engine) {
      return;
    }
    const cursor = cursorGroundRef.current;
    if (!isBuildMode || !selectedStructure || !cursor) {
      lastEvaluatedRef.current = [];
      engine.dispatch({ type: 'build/previewUpdated', preview: null });
      return;
    }

    const dragStart = dragStartRef.current;
    const isLineDrag = Boolean(dragStart && selectedStructure.placementMode === 'line');
    const dragMode = isShiftHeldRef.current ? 'box' : 'line';
    const evaluated =
      isLineDrag && dragStart
        ? computeWallLinePlacements(
            selectedStructure,
            dragStart,
            cursor,
            rotationY,
            structuresRef.current,
            mapSize,
            resolveDefinition,
            dragMode,
            blockedRanges
          )
        : [
            evaluateSinglePlacement(
              selectedStructure,
              cursor.x,
              cursor.z,
              rotationY,
              structuresRef.current,
              mapSize,
              resolveDefinition,
              blockedRanges
            ),
          ];

    let cellMap: OccupiedCellMap | null = null;
    if (isAutoTilingWallDefinition(selectedStructure)) {
      const virtualStructures: StructureFootprintRef[] = [...structuresRef.current];
      for (const item of evaluated) {
        if (item.isValid) {
          virtualStructures.push({
            structureId: item.structureId,
            x: item.x,
            z: item.z,
            rotationY: item.rotationY,
          });
        }
      }
      cellMap = buildOccupiedCellMap(virtualStructures, resolveDefinition);
    }

    lastEvaluatedRef.current = evaluated;
    engine.dispatch({
      type: 'build/previewUpdated',
      preview: {
        active: true,
        structure: selectedStructure,
        placements: evaluated.map((item) => {
          const wallConnection =
            cellMap && item.status !== 'blocked'
              ? computeWallConnectionProfile(item, cellMap)
              : undefined;
          return {
            x: item.x,
            z: item.z,
            rotationY: item.rotationY,
            isValid: item.isValid,
            status: item.status,
            structure: selectedStructure,
            wallConnection,
          };
        }),
      },
    });
  }, [
    blockedRanges,
    engine,
    isBuildMode,
    mapSize,
    resolveDefinition,
    rotationY,
    selectedStructure,
  ]);

  const exitBuildMode = useCallback(() => {
    dragStartRef.current = null;
    rightClickStartRef.current = null;
    isShiftHeldRef.current = false;
    lastEvaluatedRef.current = [];
    lastPreviewKeyRef.current = '';
    setSelectedPlacedStructureId(null);
    setIsBuildMode(false);
    clearHoveredStructure();
    engine?.dispatch({ type: 'build/previewUpdated', preview: null });
  }, [clearHoveredStructure, engine]);

  const toggleBuildMode = useCallback(() => {
    if (!enabled) {
      return;
    }
    setIsBuildMode((prev) => {
      if (prev) {
        dragStartRef.current = null;
        rightClickStartRef.current = null;
        isShiftHeldRef.current = false;
        lastEvaluatedRef.current = [];
        lastPreviewKeyRef.current = '';
        setSelectedPlacedStructureId(null);
        return false;
      }
      lastPreviewKeyRef.current = '';
      setSelectedPlacedStructureId(null);
      setSelectedStructureId((currentId) =>
        currentId && catalogMap.has(currentId) ? currentId : (catalog[0]?.id ?? null)
      );
      return true;
    });
  }, [catalog, catalogMap, enabled]);

  const selectStructure = useCallback(
    (id: string | null) => {
      dragStartRef.current = null;
      rightClickStartRef.current = null;
      lastPreviewKeyRef.current = '';
      if (id && !catalogMap.has(id)) {
        return;
      }
      if (id) {
        setSelectedPlacedStructureId(null);
        clearHoveredStructure();
      }
      setSelectedStructureId(id);
    },
    [catalogMap, clearHoveredStructure]
  );

  const rotate = useCallback(() => {
    lastPreviewKeyRef.current = '';
    setRotationIndex((prev) => (prev + 1) % 4);
  }, []);

  const deleteSelectedStructure = useCallback(() => {
    if (!selectedPlacedStructureId || !canDeleteSelectedStructure) {
      return;
    }
    onRemoveRef.current?.(selectedPlacedStructureId);
    setSelectedPlacedStructureId(null);
  }, [canDeleteSelectedStructure, selectedPlacedStructureId]);

  // Clear selection if the structure was removed locally or by another player.
  useEffect(() => {
    if (
      selectedPlacedStructureId &&
      !structures.some((item) => item.id === selectedPlacedStructureId)
    ) {
      setSelectedPlacedStructureId(null);
    }
  }, [selectedPlacedStructureId, structures]);

  // Suspend camera pointer lock whenever Build Mode is active (even with no blueprint selected).
  useEffect(() => {
    if (!engine) {
      return;
    }
    const active = enabled && isBuildMode;
    engine.dispatch({ type: 'build/inputModeChanged', active });
    if (!active) {
      engine.dispatch({ type: 'build/structureHovered', structureId: null });
      engine.dispatch({ type: 'build/structureSelected', structureId: null });
      hoveredStructureIdRef.current = null;
    }
    return () => {
      engine.dispatch({ type: 'build/inputModeChanged', active: false });
    };
  }, [enabled, engine, isBuildMode]);

  // Sync placed-structure selection highlight to the engine.
  useEffect(() => {
    if (!engine) {
      return;
    }
    engine.dispatch({
      type: 'build/structureSelected',
      structureId: enabled && isBuildMode ? selectedPlacedStructureId : null,
    });
  }, [enabled, engine, isBuildMode, selectedPlacedStructureId]);

  // Keep wireframe preview synced when placement mode or blueprint selection changes.
  useEffect(() => {
    if (!engine) {
      return;
    }
    const placementArmed = enabled && isBuildMode && Boolean(selectedStructure);
    if (!placementArmed) {
      dragStartRef.current = null;
      lastEvaluatedRef.current = [];
      engine.dispatch({ type: 'build/previewUpdated', preview: null });
      return;
    }
    updatePreview();
  }, [enabled, engine, isBuildMode, selectedStructure, updatePreview]);

  // Recompute preview when structures change (e.g. after placement or remote sync).
  useEffect(() => {
    lastPreviewKeyRef.current = '';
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

  // Global hotkeys: B toggle, R rotate, Delete/Backspace remove selected, Esc cancel/exit.
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') {
      return;
    }

    const onKeyDown = (event: KeyboardEvent): void => {
      if (isEditableTarget(event.target)) {
        return;
      }
      if (event.key === 'Shift') {
        if (!isShiftHeldRef.current) {
          isShiftHeldRef.current = true;
          if (dragStartRef.current && selectedStructure?.placementMode === 'line') {
            updatePreview();
          }
        }
        return;
      }
      if (event.repeat) {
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
      if (
        (event.code === 'Delete' || event.code === 'Backspace') &&
        selectedPlacedStructureId &&
        canDeleteSelectedStructure
      ) {
        event.preventDefault();
        deleteSelectedStructure();
        return;
      }
      if (event.code === 'Escape') {
        if (dragStartRef.current) {
          dragStartRef.current = null;
          updatePreview();
        } else if (selectedPlacedStructureId) {
          setSelectedPlacedStructureId(null);
        } else {
          exitBuildMode();
        }
      }
    };

    const onKeyUp = (event: KeyboardEvent): void => {
      if (event.key !== 'Shift' || !isShiftHeldRef.current) {
        return;
      }
      isShiftHeldRef.current = false;
      if (dragStartRef.current && selectedStructure?.placementMode === 'line') {
        updatePreview();
      }
    };

    const onWindowBlur = (): void => {
      if (!isShiftHeldRef.current) {
        return;
      }
      isShiftHeldRef.current = false;
      if (dragStartRef.current && selectedStructure?.placementMode === 'line') {
        updatePreview();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [
    canDeleteSelectedStructure,
    deleteSelectedStructure,
    enabled,
    exitBuildMode,
    isBuildMode,
    rotate,
    selectedPlacedStructureId,
    selectedStructure,
    toggleBuildMode,
    updatePreview,
  ]);

  // Capture-phase interception keeps Build Mode clicks decoupled from camera modes.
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
      const prevShift = isShiftHeldRef.current;
      isShiftHeldRef.current = event.shiftKey;
      if (selectedStructure) {
        const ground = engine.screenToGroundPoint(event.clientX, event.clientY);
        if (ground) {
          cursorGroundRef.current = ground;
          const snapped = snapWorldToGrid(
            selectedStructure,
            ground.x,
            ground.z,
            rotationY,
            mapSize
          );
          const dragStart = dragStartRef.current;
          const previewKey = `${selectedStructure.id}|${snapped.x}|${snapped.z}|${rotationIndex}|${dragStart ? `${dragStart.x},${dragStart.z}` : ''}|${isShiftHeldRef.current ? 1 : 0}`;
          if (prevShift === isShiftHeldRef.current && previewKey === lastPreviewKeyRef.current) {
            return;
          }
          lastPreviewKeyRef.current = previewKey;
          updatePreview();
        }
        return;
      }

      const hoveredId = engine.screenToStructureId(event.clientX, event.clientY);
      if (hoveredId !== hoveredStructureIdRef.current) {
        hoveredStructureIdRef.current = hoveredId;
        engine.dispatch({ type: 'build/structureHovered', structureId: hoveredId });
      }
    };

    const onPointerDownCapture = (event: PointerEvent): void => {
      isShiftHeldRef.current = event.shiftKey;
      if (event.target !== canvas) {
        return;
      }

      if (event.button === 2) {
        if (dragStartRef.current) {
          event.stopPropagation();
          dragStartRef.current = null;
          lastPreviewKeyRef.current = '';
          updatePreview();
          return;
        }
        if (!selectedStructure) {
          // Do not stopPropagation so right-drag still orbits the 3/4 camera.
          rightClickStartRef.current = {
            x: event.clientX,
            y: event.clientY,
            structureId: engine.screenToStructureId(event.clientX, event.clientY),
          };
          return;
        }
        exitBuildMode();
        return;
      }

      if (event.button !== 0) {
        return;
      }

      // Stop left-click in capture phase before it reaches <canvas> (camera controls).
      event.stopPropagation();
      if (!selectedStructure) {
        const pickedId = engine.screenToStructureId(event.clientX, event.clientY);
        setSelectedPlacedStructureId(pickedId);
        return;
      }

      const ground = engine.screenToGroundPoint(event.clientX, event.clientY);
      if (!ground) {
        return;
      }
      cursorGroundRef.current = ground;
      dragStartRef.current = ground;
      lastPreviewKeyRef.current = '';
      updatePreview();
    };

    const onClickCapture = (event: MouseEvent): void => {
      if (event.target === canvas) {
        event.stopPropagation();
      }
    };

    const onPointerUp = (event: PointerEvent): void => {
      if (event.button === 2 && rightClickStartRef.current) {
        const start = rightClickStartRef.current;
        rightClickStartRef.current = null;
        const dist = Math.hypot(event.clientX - start.x, event.clientY - start.y);
        if (dist <= RIGHT_CLICK_DRAG_THRESHOLD_PX) {
          if (start.structureId) {
            onRemoveRef.current?.(start.structureId);
            setSelectedPlacedStructureId((prev) =>
              prev === start.structureId ? null : prev
            );
          } else {
            exitBuildMode();
          }
        }
        return;
      }

      if (event.button !== 0 || !dragStartRef.current) {
        return;
      }
      const ground = engine.screenToGroundPoint(event.clientX, event.clientY);
      if (ground) {
        cursorGroundRef.current = ground;
      }
      lastPreviewKeyRef.current = '';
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
      } else if (lastEvaluatedRef.current.length > 0) {
        onPlacementBlockedRef.current?.(
          'Cannot build here: space is blocked or out of bounds.'
        );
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
  }, [enabled, engine, exitBuildMode, isBuildMode, mapSize, rotationIndex, rotationY, selectedStructure, updatePreview]);

  return {
    isBuildMode,
    selectedStructureId,
    selectedStructure,
    selectedPlacedStructureId,
    canDeleteSelectedStructure,
    rotationY,
    rotationDeg,
    resolveDefinition,
    toggleBuildMode,
    exitBuildMode,
    selectStructure,
    rotate,
    deleteSelectedStructure,
  };
}
