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
  type MapZoneRect,
  type OccupiedCellMap,
  type StructureDefinition,
  type StructureFootprintRef,
  type StructurePlacementInput,
  type StructureSnapshot,
} from '@average.dev/palisade-shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameEngine } from '../../engine/core/GameEngine';
import { isEditableTarget } from '../../utils/dom';

export interface MarqueeRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface UseBuildModeOptions {
  catalog: readonly StructureDefinition[];
  structures: readonly StructureSnapshot[];
  engine: GameEngine | null;
  localSessionId?: string | null;
  mapSize?: number;
  blockedRanges?: readonly GridCellRange[];
  buildBoundsRect?: MapZoneRect | null;
  availableGold?: number | null;
  enabled?: boolean;
  onPlaceStructures: (placements: StructurePlacementInput[]) => void;
  onRemoveStructure?: (structureId: string) => void;
  onRemoveStructures?: (structureIds: string[]) => void;
  onUpgradeStructures?: (structureIds: string[]) => void;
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
  buildBoundsRect = null,
  availableGold = null,
  enabled = true,
  onPlaceStructures,
  onRemoveStructure,
  onRemoveStructures,
  onUpgradeStructures,
  onPlacementBlocked,
}: UseBuildModeOptions) {
  const [isBuildMode, setIsBuildMode] = useState(false);
  const [selectedStructureId, setSelectedStructureId] = useState<string | null>(null);
  const [selectedPlacedStructureIds, setSelectedPlacedStructureIds] = useState<string[]>(
    []
  );
  const [marqueeRect, setMarqueeRect] = useState<MarqueeRect | null>(null);
  const [rotationIndex, setRotationIndex] = useState(0);

  const lastSelectedBlueprintIdRef = useRef<string | null>(null);
  const marqueeStartRef = useRef<{ x: number; y: number } | null>(null);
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
  const onRemoveBatchRef = useRef(onRemoveStructures);
  const onUpgradeRef = useRef(onUpgradeStructures);
  const onPlacementBlockedRef = useRef(onPlacementBlocked);
  const buildBoundsRef = useRef(buildBoundsRect);
  const availableGoldRef = useRef(availableGold);
  structuresRef.current = structures;
  onPlaceRef.current = onPlaceStructures;
  onRemoveRef.current = onRemoveStructure;
  onRemoveBatchRef.current = onRemoveStructures;
  onUpgradeRef.current = onUpgradeStructures;
  onPlacementBlockedRef.current = onPlacementBlocked;
  buildBoundsRef.current = buildBoundsRect;
  availableGoldRef.current = availableGold;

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

  const selectedPlacedStructureId = selectedPlacedStructureIds[0] ?? null;

  const selectedPlacedStructures = useMemo(() => {
    if (!isBuildMode || selectedPlacedStructureIds.length === 0) {
      return [];
    }
    const idSet = new Set(selectedPlacedStructureIds);
    return structures.filter((item) => idSet.has(item.id));
  }, [isBuildMode, selectedPlacedStructureIds, structures]);

  const selectedPlacedStructure = selectedPlacedStructures[0] ?? null;

  const canDeleteSelectedStructure = Boolean(
    selectedPlacedStructures.length > 0 &&
      (onRemoveStructure || onRemoveStructures) &&
      (!localSessionId ||
        selectedPlacedStructures.every((s) => s.ownerSessionId === localSessionId))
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
    const evaluatedRaw =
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

    const bounds = buildBoundsRef.current;
    const goldCap = availableGoldRef.current;
    const unitCost = selectedStructure.goldCost ?? 0;
    let runningCost = 0;
    const evaluated = evaluatedRaw.map((item) => {
      if (!item.isValid) {
        return item;
      }
      if (
        bounds &&
        (item.x < bounds.minX ||
          item.x > bounds.maxX ||
          item.z < bounds.minZ ||
          item.z > bounds.maxZ)
      ) {
        return { ...item, isValid: false, status: 'blocked' as const };
      }
      if (goldCap !== null && runningCost + unitCost > goldCap) {
        return { ...item, isValid: false, status: 'blocked' as const };
      }
      runningCost += unitCost;
      return item;
    });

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
    marqueeStartRef.current = null;
    isShiftHeldRef.current = false;
    lastEvaluatedRef.current = [];
    lastPreviewKeyRef.current = '';
    setMarqueeRect(null);
    setSelectedPlacedStructureIds([]);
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
        marqueeStartRef.current = null;
        isShiftHeldRef.current = false;
        lastEvaluatedRef.current = [];
        lastPreviewKeyRef.current = '';
        setMarqueeRect(null);
        setSelectedPlacedStructureIds([]);
        return false;
      }
      lastPreviewKeyRef.current = '';
      setMarqueeRect(null);
      setSelectedPlacedStructureIds([]);
      const remembered = lastSelectedBlueprintIdRef.current;
      // Restore exact last selection state: stays unselected (null) if nothing was selected.
      setSelectedStructureId(
        remembered && catalogMap.has(remembered) ? remembered : null
      );
      return true;
    });
  }, [catalogMap, enabled]);

  const deselectBlueprint = useCallback(() => {
    dragStartRef.current = null;
    lastPreviewKeyRef.current = '';
    lastSelectedBlueprintIdRef.current = null;
    setSelectedStructureId(null);
    clearHoveredStructure();
    engine?.dispatch({ type: 'build/previewUpdated', preview: null });
  }, [clearHoveredStructure, engine]);

  const clearPlacedSelection = useCallback(() => {
    setSelectedPlacedStructureIds([]);
  }, []);

  const selectStructure = useCallback(
    (id: string | null) => {
      dragStartRef.current = null;
      rightClickStartRef.current = null;
      marqueeStartRef.current = null;
      setMarqueeRect(null);
      lastPreviewKeyRef.current = '';
      if (id && !catalogMap.has(id)) {
        return;
      }
      if (id) {
        setSelectedPlacedStructureIds([]);
        clearHoveredStructure();
      }
      lastSelectedBlueprintIdRef.current = id;
      setSelectedStructureId(id);
    },
    [catalogMap, clearHoveredStructure]
  );

  const rotate = useCallback(() => {
    lastPreviewKeyRef.current = '';
    setRotationIndex((prev) => (prev + 1) % 4);
  }, []);

  const deleteSelectedStructure = useCallback(() => {
    if (selectedPlacedStructureIds.length === 0 || !canDeleteSelectedStructure) {
      return;
    }
    if (selectedPlacedStructureIds.length > 1 && onRemoveBatchRef.current) {
      onRemoveBatchRef.current([...selectedPlacedStructureIds]);
    } else if (onRemoveRef.current) {
      for (const id of selectedPlacedStructureIds) {
        onRemoveRef.current(id);
      }
    } else if (onRemoveBatchRef.current) {
      onRemoveBatchRef.current([...selectedPlacedStructureIds]);
    }
    setSelectedPlacedStructureIds([]);
  }, [canDeleteSelectedStructure, selectedPlacedStructureIds]);

  const upgradeSelectedStructures = useCallback(
    (ids?: readonly string[]) => {
      const targetIds = ids ?? selectedPlacedStructureIds;
      if (targetIds.length === 0 || !onUpgradeRef.current) {
        return;
      }
      onUpgradeRef.current([...targetIds]);
    },
    [selectedPlacedStructureIds]
  );

  // Prune selections if any structures were removed locally or remotely.
  useEffect(() => {
    if (selectedPlacedStructureIds.length === 0) {
      return;
    }
    const existing = new Set(structures.map((item) => item.id));
    const filtered = selectedPlacedStructureIds.filter((id) => existing.has(id));
    if (filtered.length !== selectedPlacedStructureIds.length) {
      setSelectedPlacedStructureIds(filtered);
    }
  }, [selectedPlacedStructureIds, structures]);

  // Suspend camera pointer lock whenever Build Mode is active (even with no blueprint selected).
  useEffect(() => {
    if (!engine) {
      return;
    }
    const active = enabled && isBuildMode;
    engine.dispatch({ type: 'build/inputModeChanged', active });
    if (!active) {
      engine.dispatch({ type: 'build/structureHovered', structureId: null });
      engine.dispatch({ type: 'build/structuresSelected', structureIds: [] });
      hoveredStructureIdRef.current = null;
    }
    return () => {
      engine.dispatch({ type: 'build/inputModeChanged', active: false });
    };
  }, [enabled, engine, isBuildMode]);

  // Sync placed-structure multi-selection highlights to the engine.
  useEffect(() => {
    if (!engine) {
      return;
    }
    engine.dispatch({
      type: 'build/structuresSelected',
      structureIds: enabled && isBuildMode ? selectedPlacedStructureIds : [],
    });
  }, [enabled, engine, isBuildMode, selectedPlacedStructureIds]);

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
      if (event.code === 'KeyV') {
        deselectBlueprint();
        return;
      }
      if (
        (event.code === 'Delete' || event.code === 'Backspace') &&
        selectedPlacedStructureIds.length > 0 &&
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
        } else if (selectedPlacedStructureIds.length > 0) {
          setSelectedPlacedStructureIds([]);
        } else if (selectedStructureId) {
          deselectBlueprint();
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
    deselectBlueprint,
    enabled,
    exitBuildMode,
    isBuildMode,
    rotate,
    selectedPlacedStructureIds.length,
    selectedStructure,
    selectedStructureId,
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

      if (marqueeStartRef.current) {
        const start = marqueeStartRef.current;
        const left = Math.min(start.x, event.clientX);
        const top = Math.min(start.y, event.clientY);
        setMarqueeRect({
          left,
          top,
          width: Math.abs(event.clientX - start.x),
          height: Math.abs(event.clientY - start.y),
        });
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
        deselectBlueprint();
        return;
      }

      if (event.button !== 0) {
        return;
      }

      // Stop left-click in capture phase before it reaches <canvas> (camera controls).
      event.stopPropagation();
      if (!selectedStructure) {
        if (event.shiftKey) {
          marqueeStartRef.current = { x: event.clientX, y: event.clientY };
          setMarqueeRect({ left: event.clientX, top: event.clientY, width: 0, height: 0 });
          return;
        }
        const pickedId = engine.screenToStructureId(event.clientX, event.clientY);
        setSelectedPlacedStructureIds(pickedId ? [pickedId] : []);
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
            setSelectedPlacedStructureIds((prev) =>
              prev.filter((id) => id !== start.structureId)
            );
          } else {
            exitBuildMode();
          }
        }
        return;
      }

      if (event.button === 0 && marqueeStartRef.current) {
        const start = marqueeStartRef.current;
        marqueeStartRef.current = null;
        setMarqueeRect(null);
        const dx = Math.abs(event.clientX - start.x);
        const dy = Math.abs(event.clientY - start.y);
        if (dx < 6 && dy < 6) {
          const pickedId = engine.screenToStructureId(event.clientX, event.clientY);
          if (pickedId) {
            const target = structuresRef.current.find((s) => s.id === pickedId);
            if (!localSessionId || target?.ownerSessionId === localSessionId) {
              setSelectedPlacedStructureIds((prev) =>
                prev.includes(pickedId)
                  ? prev.filter((id) => id !== pickedId)
                  : [...prev, pickedId]
              );
            }
          }
        } else {
          const hitIds = engine.getStructureIdsInScreenRect({
            left: Math.min(start.x, event.clientX),
            top: Math.min(start.y, event.clientY),
            right: Math.max(start.x, event.clientX),
            bottom: Math.max(start.y, event.clientY),
          });
          const ownedIds = localSessionId
            ? hitIds.filter(
                (id) =>
                  structuresRef.current.find((s) => s.id === id)?.ownerSessionId ===
                  localSessionId
              )
            : hitIds;
          setSelectedPlacedStructureIds(ownedIds);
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
        lastSelectedBlueprintIdRef.current = validPlacements[0].structureId;
        onPlaceRef.current(validPlacements);
      } else if (lastEvaluatedRef.current.length > 0) {
        onPlacementBlockedRef.current?.(
          'Cannot build here: space is blocked, outside your sector, or insufficient gold.'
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
  }, [
    deselectBlueprint,
    enabled,
    engine,
    exitBuildMode,
    isBuildMode,
    localSessionId,
    mapSize,
    rotationIndex,
    rotationY,
    selectedStructure,
    updatePreview,
  ]);

  return {
    isBuildMode,
    selectedStructureId,
    selectedStructure,
    selectedPlacedStructureId,
    selectedPlacedStructureIds,
    selectedPlacedStructures,
    marqueeRect,
    canDeleteSelectedStructure,
    rotationY,
    rotationDeg,
    resolveDefinition,
    toggleBuildMode,
    exitBuildMode,
    deselectBlueprint,
    clearPlacedSelection,
    selectStructure,
    rotate,
    deleteSelectedStructure,
    upgradeSelectedStructures,
  };
}
