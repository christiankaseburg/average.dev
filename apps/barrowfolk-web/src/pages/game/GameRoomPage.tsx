import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  BUILDER_CONSTANTS,
  ZOMBIE_DEFENSE_CONSTANTS,
  canUseWeaponWithLoadout,
  getGameModeDefinition,
  normalizeBuilderAngle,
  type PlayerInputPayload,
  type PlaygroundQuickAction,
  type ResourceNodeSnapshot,
  type WeaponType,
} from '@average.dev/barrowfolk-shared';
import {
  computeHarvestApproachPoint,
  findAttackHarvestTarget,
} from '../../components/arena/resources/harvestTargeting';
import { DEFAULT_ISOMETRIC_CAMERA_YAW, type TouchLookDelta } from '../../components/arena/FollowCamera';
import type { WorldMoveTarget } from '../../components/arena/MoveTargetMarker';
import {
  cyclePerspective,
  loadSavedPerspective,
  savePerspective,
  type CameraPerspective,
} from '../../components/arena/camera/perspectiveConfig';
import { useAssetPreloader } from '../../hooks/useAssetPreloader';
import { useGameRoom } from '../../hooks/useGameRoom';
import { usePlayerControls } from '../../hooks/usePlayerControls';
import { useTouchDevice } from '../../hooks/useTouchDevice';
import type { PlaygroundSpawnTarget } from './BuilderPanel';
import { GameRoomView } from './GameRoomView';

const EMPTY_KEYS: PlayerInputPayload = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  jump: false,
};

export function GameRoomPage() {
  const { roomId } = useParams<{ roomId: string }>();
  const room = useGameRoom(roomId);
  const preload = useAssetPreloader(room.isConnected);
  const [isInventoryOpen, setIsInventoryOpen] = useState(false);
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [armedBuildableId, setArmedBuildableId] = useState<string | null>(null);
  const [armedSpawnTarget, setArmedSpawnTarget] = useState<PlaygroundSpawnTarget | null>(null);
  const [selectedStructureId, setSelectedStructureId] = useState<string | null>(null);
  const [movingStructureId, setMovingStructureId] = useState<string | null>(null);
  const [builderGridSize, setBuilderGridSize] = useState<number | null>(
    BUILDER_CONSTANTS.DEFAULT_GRID_SIZE
  );
  const [builderChainSnapEnabled, setBuilderChainSnapEnabled] = useState(true);
  const [builderRotationY, setBuilderRotationY] = useState(0);
  const [builderWireframeAll, setBuilderWireframeAll] = useState(false);
  const [lootingSessionId, setLootingSessionId] = useState<string | null>(null);
  const [bowWarning, setBowWarning] = useState<string | null>(null);
  const [perspective, setPerspective] = useState<CameraPerspective>(() =>
    loadSavedPerspective()
  );
  const [otsShoulderSide, setOtsShoulderSide] = useState<1 | -1>(1);
  const [isAdsActive, setIsAdsActive] = useState(false);
  const [isPointerLocked, setIsPointerLocked] = useState(false);
  const [moveTarget, setMoveTarget] = useState<WorldMoveTarget | null>(null);
  const [pendingHarvestNodeId, setPendingHarvestNodeId] = useState<string | null>(null);
  const isTouchDevice = useTouchDevice();
  const bowWarningTimerRef = useRef<number | null>(null);
  const harvestHoldingRef = useRef(false);
  const attackHarvestActiveRef = useRef(false);
  const pendingHarvestNodeIdRef = useRef<string | null>(null);
  const localAimYawRef = useRef<number | null>(null);
  const cameraYawRef = useRef<number>(DEFAULT_ISOMETRIC_CAMERA_YAW);
  const latestKeysRef = useRef<PlayerInputPayload>({ ...EMPTY_KEYS });
  const touchMoveRef = useRef<{ moveX: number; moveZ: number }>({ moveX: 0, moveZ: 0 });
  const touchJumpRef = useRef(false);
  const touchAimYawRef = useRef<number | null>(null);
  const touchLookDeltaRef = useRef<TouchLookDelta>({ dx: 0, dy: 0 });
  const moveTargetRef = useRef<WorldMoveTarget | null>(null);
  const lastTouchEmitAtRef = useRef(0);

  // Inform server as soon as assets finish preloading while in lobby.
  const { setReadyState, isConnected, phase, localPlayer, gameType } = room;
  const modeDef = getGameModeDefinition(gameType);
  const canBuild = modeDef.builderMode !== 'disabled';
  const localAssetsLoaded = Boolean(localPlayer?.assetsLoaded);

  useEffect(() => {
    if (!isConnected || phase !== 'lobby') return;
    if (preload.status === 'ready' && !localAssetsLoaded) {
      setReadyState({ assetsLoaded: true });
    }
  }, [isConnected, phase, preload.status, localAssetsLoaded, setReadyState]);

  useEffect(() => {
    if (phase === 'lobby') {
      setIsInventoryOpen(false);
      setLootingSessionId(null);
    }
    if (phase !== 'playing' || !room.localPlayer?.isAlive || !canBuild) {
      setIsBuilderOpen(false);
      setArmedBuildableId(null);
      setArmedSpawnTarget(null);
      setSelectedStructureId(null);
      setMovingStructureId(null);
    }
  }, [phase, room.localPlayer?.isAlive, canBuild]);

  useEffect(() => {
    if (!selectedStructureId) return;
    if (!room.structures.some((s) => s.id === selectedStructureId)) {
      setSelectedStructureId(null);
      if (movingStructureId === selectedStructureId) {
        setMovingStructureId(null);
      }
    }
  }, [room.structures, selectedStructureId, movingStructureId]);

  const lootingPlayer = lootingSessionId
    ? (room.players.find((p) => p.sessionId === lootingSessionId && !p.isAlive) ?? null)
    : null;

  useEffect(() => {
    if (!lootingSessionId) return;
    if (
      !room.localPlayer?.isAlive ||
      !lootingPlayer ||
      room.nearbyLootablePlayer?.sessionId !== lootingSessionId
    ) {
      setLootingSessionId(null);
    }
  }, [lootingSessionId, lootingPlayer, room.localPlayer?.isAlive, room.nearbyLootablePlayer?.sessionId]);

  const handleToggleReady = useCallback(() => {
    if (preload.status !== 'ready') return;
    const currentlyReady = Boolean(room.localPlayer?.isReady);
    room.setReadyState({ assetsLoaded: true, isReady: !currentlyReady });
  }, [preload.status, room]);

  const handleToggleInventory = useCallback(() => {
    setIsInventoryOpen((prev) => {
      const next = !prev;
      if (next) {
        setIsBuilderOpen(false);
      }
      return next;
    });
  }, []);

  const handleToggleBuilder = useCallback(() => {
    if (!canBuild) return;
    setIsBuilderOpen((prev) => {
      const next = !prev;
      if (next) {
        setIsInventoryOpen(false);
      } else {
        setArmedBuildableId(null);
        setArmedSpawnTarget(null);
        setMovingStructureId(null);
      }
      return next;
    });
  }, [canBuild]);

  const handleSelectBuildable = useCallback((buildableId: string | null) => {
    setArmedBuildableId(buildableId);
    setMovingStructureId(null);
    if (buildableId !== null) {
      setArmedSpawnTarget(null);
      setSelectedStructureId(null);
    }
  }, []);

  const handleSelectSpawnTarget = useCallback(
    (target: PlaygroundSpawnTarget | null) => {
      setArmedSpawnTarget(target);
      if (target !== null) {
        setArmedBuildableId(null);
        setMovingStructureId(null);
        setSelectedStructureId(null);
      }
    },
    []
  );

  const handleBuilderConfirmSpawn = useCallback(
    (x: number, z: number) => {
      if (!armedSpawnTarget) return;
      if (armedSpawnTarget.kind === 'npc') {
        room.spawnPlaygroundNpc({
          npcType: armedSpawnTarget.npcType,
          x,
          z,
        });
        return;
      }
      if (armedSpawnTarget.kind === 'weapon') {
        room.spawnPlaygroundItem({
          kind: 'weapon',
          weapon: armedSpawnTarget.weapon,
          x,
          z,
        });
        return;
      }
      room.spawnPlaygroundItem({
        kind: 'armor',
        slot: armedSpawnTarget.slot,
        x,
        z,
      });
    },
    [armedSpawnTarget, room]
  );

  const handleTriggerPlaygroundAction = useCallback(
    (action: PlaygroundQuickAction) => {
      room.triggerPlaygroundAction({ action });
    },
    [room]
  );

  const handleBuilderRotate = useCallback(
    (direction: 1 | -1) => {
      const delta = direction * BUILDER_CONSTANTS.ROTATION_STEP_RAD;
      if (selectedStructureId && !armedBuildableId && !movingStructureId) {
        const target = room.structures.find((s) => s.id === selectedStructureId);
        if (target) {
          room.updateStructure({
            id: target.id,
            x: target.x,
            z: target.z,
            rotationY: normalizeBuilderAngle(target.rotationY + delta),
          });
          return;
        }
      }
      setBuilderRotationY((prev) => normalizeBuilderAngle(prev + delta));
    },
    [selectedStructureId, armedBuildableId, movingStructureId, room]
  );

  const handleBuilderCycleGrid = useCallback(() => {
    setBuilderGridSize((prev) => {
      if (prev === BUILDER_CONSTANTS.DEFAULT_GRID_SIZE) {
        return BUILDER_CONSTANTS.FINE_GRID_SIZE;
      }
      if (prev === BUILDER_CONSTANTS.FINE_GRID_SIZE) {
        return null;
      }
      return BUILDER_CONSTANTS.DEFAULT_GRID_SIZE;
    });
  }, []);

  const handleBuilderConfirmPlace = useCallback(
    (x: number, z: number, rotationY: number) => {
      if (movingStructureId) {
        room.updateStructure({ id: movingStructureId, x, z, rotationY });
        setMovingStructureId(null);
        return;
      }
      if (armedBuildableId) {
        room.placeStructure({ buildableId: armedBuildableId, x, z, rotationY });
      }
    },
    [movingStructureId, armedBuildableId, room]
  );

  const handleBuilderSelectStructure = useCallback((structureId: string | null) => {
    setSelectedStructureId((prev) => (prev === structureId ? null : structureId));
  }, []);

  const handleBuilderStartMoveSelected = useCallback(() => {
    if (!selectedStructureId) return;
    const target = room.structures.find((s) => s.id === selectedStructureId);
    if (!target) return;
    setArmedBuildableId(null);
    setBuilderRotationY(target.rotationY);
    setMovingStructureId((prev) => (prev === target.id ? null : target.id));
  }, [selectedStructureId, room.structures]);

  const handleBuilderDeleteSelected = useCallback(() => {
    if (!selectedStructureId) return;
    room.removeStructure({ id: selectedStructureId });
    setSelectedStructureId(null);
    setMovingStructureId(null);
  }, [selectedStructureId, room]);

  const handleBuilderClearAll = useCallback(() => {
    room.clearStructures();
    setSelectedStructureId(null);
    setMovingStructureId(null);
  }, [room]);

  const handleBuilderCancelAction = useCallback(() => {
    if (movingStructureId) {
      setMovingStructureId(null);
      return;
    }
    if (armedSpawnTarget) {
      setArmedSpawnTarget(null);
      return;
    }
    if (armedBuildableId) {
      setArmedBuildableId(null);
      return;
    }
    if (selectedStructureId) {
      setSelectedStructureId(null);
      return;
    }
    setIsBuilderOpen(false);
  }, [movingStructureId, armedSpawnTarget, armedBuildableId, selectedStructureId]);

  const emitCurrentInput = useCallback(
    (overrides?: {
      keys?: PlayerInputPayload;
      aimRotationY?: number | null;
      cameraYaw?: number;
      moveTarget?: WorldMoveTarget | null;
    }) => {
      const baseKeys = overrides?.keys ?? latestKeysRef.current;
      const aimRotationY =
        overrides && 'aimRotationY' in overrides
          ? overrides.aimRotationY
          : localAimYawRef.current;
      const cameraYaw = overrides?.cameraYaw ?? cameraYawRef.current;
      const activeTarget =
        overrides && 'moveTarget' in overrides
          ? overrides.moveTarget
          : moveTargetRef.current;

      const hasWasd =
        baseKeys.forward || baseKeys.backward || baseKeys.left || baseKeys.right;
      const analog = touchMoveRef.current;
      const hasAnalog = Math.hypot(analog.moveX, analog.moveZ) > 0.05;

      const payload: PlayerInputPayload = {
        ...baseKeys,
        jump: baseKeys.jump || touchJumpRef.current,
        cameraYaw,
      };

      if (hasAnalog) {
        payload.moveX = analog.moveX;
        payload.moveZ = analog.moveZ;
      } else if (!hasWasd && activeTarget) {
        payload.moveTargetX = activeTarget.x;
        payload.moveTargetZ = activeTarget.z;
      }

      if (typeof aimRotationY === 'number') {
        payload.aimRotationY = aimRotationY;
      }

      room.sendPlayerInput(payload);
    },
    [room]
  );

  const clearMoveTarget = useCallback(
    (emit = false) => {
      if (!moveTargetRef.current) return;
      moveTargetRef.current = null;
      setMoveTarget(null);
      if (emit && room.isConnected && room.phase === 'playing') {
        emitCurrentInput({ moveTarget: null });
      }
    },
    [room.isConnected, room.phase, emitCurrentInput]
  );

  const clearPendingHarvest = useCallback(() => {
    if (pendingHarvestNodeIdRef.current === null) return;
    pendingHarvestNodeIdRef.current = null;
    setPendingHarvestNodeId(null);
  }, []);

  const handleHarvestHoldStart = useCallback(
    (nodeId: string) => {
      harvestHoldingRef.current = true;
      room.harvestResource(nodeId, 'start');
    },
    [room]
  );

  const handleHarvestHoldStop = useCallback(() => {
    if (!harvestHoldingRef.current) return;
    harvestHoldingRef.current = false;
    room.harvestResource(undefined, 'stop');
  }, [room]);

  const handleSelectPerspective = useCallback(
    (next: CameraPerspective) => {
      setPerspective(next);
      savePerspective(next);
      clearPendingHarvest();
      attackHarvestActiveRef.current = false;
      handleHarvestHoldStop();
      if (next !== 'arpg') {
        clearMoveTarget(true);
      }
      if (next !== 'ots') {
        setIsAdsActive(false);
        setIsPointerLocked(false);
      }
    },
    [clearMoveTarget, clearPendingHarvest, handleHarvestHoldStop]
  );

  const handleCyclePerspective = useCallback(() => {
    handleSelectPerspective(cyclePerspective(perspective));
  }, [perspective, handleSelectPerspective]);

  const handleSwapShoulder = useCallback(() => {
    setOtsShoulderSide((prev) => (prev === 1 ? -1 : 1));
  }, []);

  const handleSetMoveTarget = useCallback(
    (target: WorldMoveTarget) => {
      clearPendingHarvest();
      handleHarvestHoldStop();
      moveTargetRef.current = target;
      setMoveTarget(target);
      emitCurrentInput({ moveTarget: target });
    },
    [clearPendingHarvest, handleHarvestHoldStop, emitCurrentInput]
  );

  const handleMovementKeyStart = useCallback(() => {
    clearPendingHarvest();
    clearMoveTarget(false);
    handleHarvestHoldStop();
  }, [clearPendingHarvest, clearMoveTarget, handleHarvestHoldStop]);

  const handleTouchMoveChange = useCallback(
    (moveX: number, moveZ: number) => {
      touchMoveRef.current = { moveX, moveZ };
      const mag = Math.hypot(moveX, moveZ);
      if (mag > 0.05) {
        clearPendingHarvest();
        clearMoveTarget(false);
        handleHarvestHoldStop();
      }
      const now = performance.now();
      if (mag === 0 || now - lastTouchEmitAtRef.current >= 40) {
        lastTouchEmitAtRef.current = now;
        emitCurrentInput();
      }
    },
    [clearPendingHarvest, clearMoveTarget, handleHarvestHoldStop, emitCurrentInput]
  );

  const handleTouchJumpChange = useCallback(
    (pressed: boolean) => {
      touchJumpRef.current = pressed;
      emitCurrentInput();
    },
    [emitCurrentInput]
  );

  const handlePlayerInput = useCallback(
    (input: PlayerInputPayload) => {
      latestKeysRef.current = input;
      emitCurrentInput({ keys: input });
    },
    [emitCurrentInput]
  );

  const isInMatch = room.isConnected && room.phase === 'playing';

  useEffect(() => {
    if (!isInMatch || !room.localPlayer?.isAlive || perspective !== 'arpg') {
      clearMoveTarget(false);
      return;
    }
    const target = moveTargetRef.current;
    if (
      target &&
      Math.hypot(target.x - room.localPlayer.x, target.z - room.localPlayer.z) <= 0.35
    ) {
      clearMoveTarget(false);
    }
  }, [
    isInMatch,
    room.localPlayer?.isAlive,
    room.localPlayer?.x,
    room.localPlayer?.z,
    perspective,
    clearMoveTarget,
  ]);

  useEffect(() => {
    if (!isInMatch || !room.localPlayer?.isAlive || perspective !== 'ots') {
      setIsAdsActive(false);
    }
  }, [isInMatch, room.localPlayer?.isAlive, perspective]);

  const handleAimChange = useCallback(
    (yaw: number) => {
      localAimYawRef.current = yaw;
      if (!isInMatch) return;
      emitCurrentInput({ aimRotationY: yaw });
    },
    [isInMatch, emitCurrentInput]
  );

  const handleCameraYawChange = useCallback(
    (yaw: number) => {
      cameraYawRef.current = yaw;
      if (!isInMatch) return;
      emitCurrentInput({ cameraYaw: yaw });
    },
    [isInMatch, emitCurrentInput]
  );

  useEffect(() => {
    if (!localPlayer) return;
    if (canUseWeaponWithLoadout(localPlayer.weapon, localPlayer.equipment)) {
      setBowWarning(null);
      if (bowWarningTimerRef.current !== null) {
        window.clearTimeout(bowWarningTimerRef.current);
        bowWarningTimerRef.current = null;
      }
    }
  }, [localPlayer]);

  useEffect(() => {
    return () => {
      if (bowWarningTimerRef.current !== null) {
        window.clearTimeout(bowWarningTimerRef.current);
      }
    };
  }, []);

  const handleClickResourceNode = useCallback(
    (node: ResourceNodeSnapshot) => {
      if (!isInMatch || !room.localPlayer?.isAlive || node.remaining <= 0) return;
      const dist = Math.hypot(
        node.x - room.localPlayer.x,
        node.z - room.localPlayer.z
      );
      if (dist <= ZOMBIE_DEFENSE_CONSTANTS.HARVEST_RANGE - 0.1) {
        clearPendingHarvest();
        clearMoveTarget(true);
        handleHarvestHoldStart(node.id);
        return;
      }

      handleHarvestHoldStop();
      pendingHarvestNodeIdRef.current = node.id;
      setPendingHarvestNodeId(node.id);
      const approach = computeHarvestApproachPoint(
        room.localPlayer.x,
        room.localPlayer.z,
        node
      );
      moveTargetRef.current = approach;
      setMoveTarget(approach);
      emitCurrentInput({ moveTarget: approach });
    },
    [
      isInMatch,
      room.localPlayer,
      clearPendingHarvest,
      clearMoveTarget,
      handleHarvestHoldStart,
      handleHarvestHoldStop,
      emitCurrentInput,
    ]
  );

  useEffect(() => {
    if (!isInMatch || !room.localPlayer?.isAlive || perspective !== 'arpg') {
      clearPendingHarvest();
      return;
    }
    const pendingId = pendingHarvestNodeIdRef.current;
    if (!pendingId) return;

    const targetNode = room.resourceNodes.find((n) => n.id === pendingId);
    if (!targetNode || targetNode.remaining <= 0) {
      clearPendingHarvest();
      return;
    }

    const dist = Math.hypot(
      targetNode.x - room.localPlayer.x,
      targetNode.z - room.localPlayer.z
    );
    if (dist <= ZOMBIE_DEFENSE_CONSTANTS.HARVEST_RANGE - 0.1) {
      clearPendingHarvest();
      clearMoveTarget(true);
      handleHarvestHoldStart(targetNode.id);
    }
  }, [
    isInMatch,
    room.localPlayer?.isAlive,
    room.localPlayer?.x,
    room.localPlayer?.z,
    room.resourceNodes,
    perspective,
    clearPendingHarvest,
    clearMoveTarget,
    handleHarvestHoldStart,
  ]);

  const handleAttackPhase = useCallback(
    (attackPhase: 'start' | 'release') => {
      const local = room.localPlayer;
      if (attackPhase === 'release') {
        if (attackHarvestActiveRef.current) {
          attackHarvestActiveRef.current = false;
          handleHarvestHoldStop();
          return;
        }
        const aimRotationY = localAimYawRef.current ?? undefined;
        room.sendAttack({ phase: 'release', aimRotationY });
        return;
      }

      if ((perspective === 'arpg' || perspective === 'ots') && local) {
        const harvestTarget = findAttackHarvestTarget({
          localPlayer: local,
          resourceNodes: room.resourceNodes,
          npcs: room.npcs,
          players: room.players,
          allowFriendlyFire: modeDef.allowFriendlyFire,
          aimYaw: localAimYawRef.current,
          requireAimAlignment: perspective === 'ots',
        });
        if (harvestTarget) {
          clearPendingHarvest();
          clearMoveTarget(true);
          attackHarvestActiveRef.current = true;
          handleHarvestHoldStart(harvestTarget.id);
          return;
        }
      }

      clearPendingHarvest();
      handleHarvestHoldStop();

      if (local && !canUseWeaponWithLoadout(local.weapon, local.equipment)) {
        setBowWarning('Equip a Quiver to fire the Bow!');
        if (bowWarningTimerRef.current !== null) {
          window.clearTimeout(bowWarningTimerRef.current);
        }
        bowWarningTimerRef.current = window.setTimeout(() => {
          setBowWarning(null);
          bowWarningTimerRef.current = null;
        }, 2400);
        return;
      }
      const aimRotationY = localAimYawRef.current ?? undefined;
      room.sendAttack({ phase: 'start', aimRotationY });
    },
    [
      room,
      perspective,
      modeDef.allowFriendlyFire,
      clearPendingHarvest,
      clearMoveTarget,
      handleHarvestHoldStart,
      handleHarvestHoldStop,
    ]
  );

  const handleSelectWeapon = useCallback(
    (weapon: WeaponType) => {
      room.equipLoadout({ weapon });
    },
    [room]
  );

  const handleCloseLoot = useCallback(() => {
    setLootingSessionId(null);
  }, []);

  const handleOpenLoot = useCallback((sessionId: string) => {
    setLootingSessionId(sessionId);
  }, []);

  useEffect(() => {
    if (!harvestHoldingRef.current) return;
    if (
      !room.isConnected ||
      room.phase !== 'playing' ||
      !room.localPlayer?.isAlive ||
      !room.nearbyResourceNode
    ) {
      attackHarvestActiveRef.current = false;
      harvestHoldingRef.current = false;
      room.harvestResource(undefined, 'stop');
    }
  }, [room]);

  const handleInteractHoldChange = useCallback(
    (holding: boolean) => {
      if (!holding) {
        handleHarvestHoldStop();
        return;
      }
      if (lootingSessionId !== null) return;
      if (room.nearbyLootablePlayer || room.nearbyPickup) return;
      if (room.phase !== 'playing' || !room.nearbyResourceNode) return;
      handleHarvestHoldStart(room.nearbyResourceNode.id);
    },
    [
      lootingSessionId,
      room.nearbyLootablePlayer,
      room.nearbyPickup,
      room.phase,
      room.nearbyResourceNode,
      handleHarvestHoldStart,
      handleHarvestHoldStop,
    ]
  );

  const handleInteract = useCallback(() => {
    if (lootingSessionId !== null) {
      setLootingSessionId(null);
      return;
    }

    const pickup = room.nearbyPickup;
    const lootTarget = room.nearbyLootablePlayer;
    const local = room.localPlayer;

    if (pickup && lootTarget && local) {
      const pickupDist = Math.hypot(pickup.x - local.x, pickup.z - local.z);
      const lootDist = Math.hypot(lootTarget.x - local.x, lootTarget.z - local.z);
      if (lootDist <= pickupDist) {
        setLootingSessionId(lootTarget.sessionId);
      } else {
        room.pickupItem(pickup.id);
      }
      return;
    }

    if (lootTarget) {
      setLootingSessionId(lootTarget.sessionId);
      return;
    }

    if (pickup) {
      room.pickupItem(pickup.id);
    }
  }, [lootingSessionId, room]);

  const canLootInCurrentPhase =
    room.isConnected &&
    (room.phase === 'playing' ||
      (room.phase === 'ended' && Boolean(room.nearbyLootablePlayer)));

  const handleEscape = useCallback(() => {
    if (lootingSessionId !== null) {
      setLootingSessionId(null);
      return;
    }
    if (isBuilderOpen) {
      handleBuilderCancelAction();
    }
  }, [lootingSessionId, isBuilderOpen, handleBuilderCancelAction]);

  const pointerLockEnabled =
    perspective === 'ots' &&
    isInMatch &&
    Boolean(room.localPlayer?.isAlive) &&
    !isBuilderOpen &&
    !isInventoryOpen &&
    !lootingPlayer &&
    !isTouchDevice;

  // Keep movement, attacks, and E pickup/loot active even while drawers are open.
  usePlayerControls(isInMatch, handlePlayerInput, {
    onAttack: handleAttackPhase,
    onSelectWeapon: handleSelectWeapon,
    onPickup: handleInteract,
    onInteractHoldChange: handleInteractHoldChange,
    onEscape: handleEscape,
    onToggleInventory: handleToggleInventory,
    onToggleBuilder: handleToggleBuilder,
    onBuilderRotate: handleBuilderRotate,
    onBuilderCycleGrid: handleBuilderCycleGrid,
    onBuilderDeleteSelected: handleBuilderDeleteSelected,
    onCyclePerspective: handleCyclePerspective,
    onSwapShoulder: handleSwapShoulder,
    onMovementKeyStart: handleMovementKeyStart,
    pickupEnabled: canLootInCurrentPhase,
    inventoryToggleEnabled: isInMatch,
    builderToggleEnabled: isInMatch && canBuild,
    builderActive: isInMatch && canBuild && isBuilderOpen,
    perspectiveToggleEnabled: isInMatch,
    otsActive: perspective === 'ots',
  });

  return (
    <GameRoomView
      roomId={room.roomId}
      lobbyName={room.lobbyName}
      gameType={room.gameType}
      phase={room.phase}
      countdownSeconds={room.countdownSeconds}
      waveNumber={room.waveNumber}
      wavePhase={room.wavePhase}
      waveTimerSeconds={room.waveTimerSeconds}
      zombiesRemaining={room.zombiesRemaining}
      winnerSessionId={room.winnerSessionId}
      maxPlayers={room.maxPlayers}
      arenaSize={room.arenaSize}
      players={room.players}
      items={room.items}
      nearbyPickup={room.nearbyPickup}
      nearbyLootablePlayer={room.nearbyLootablePlayer}
      nearbyResourceNode={room.nearbyResourceNode}
      lootingPlayer={lootingPlayer}
      projectiles={room.projectiles}
      structures={room.structures}
      resourceNodes={room.resourceNodes}
      npcs={room.npcs}
      localPlayer={room.localPlayer}
      playersRef={room.playersRef}
      projectilesRef={room.projectilesRef}
      npcsRef={room.npcsRef}
      localAimYawRef={localAimYawRef}
      cameraYawRef={cameraYawRef}
      perspective={perspective}
      otsShoulderSide={otsShoulderSide}
      isAdsActive={isAdsActive}
      pointerLockEnabled={pointerLockEnabled}
      isPointerLocked={isPointerLocked}
      isTouchDevice={isTouchDevice}
      moveTarget={moveTarget}
      pendingHarvestNodeId={pendingHarvestNodeId}
      touchLookDeltaRef={touchLookDeltaRef}
      touchAimYawRef={touchAimYawRef}
      onAimChange={handleAimChange}
      onCameraYawChange={handleCameraYawChange}
      onSelectPerspective={handleSelectPerspective}
      onPointerLockChange={setIsPointerLocked}
      onAdsChange={setIsAdsActive}
      onSwapShoulder={handleSwapShoulder}
      onSetMoveTarget={handleSetMoveTarget}
      onClickResourceNode={handleClickResourceNode}
      onTouchMoveChange={handleTouchMoveChange}
      onTouchJumpChange={handleTouchJumpChange}
      onInteractStart={() => {
        handleInteract();
        handleInteractHoldChange(true);
      }}
      onInteractEnd={() => handleInteractHoldChange(false)}
      messages={room.messages}
      localSessionId={room.localSessionId}
      isHost={room.isHost}
      isConnected={room.isConnected}
      bowWarning={bowWarning}
      isInventoryOpen={isInventoryOpen}
      isBuilderOpen={isBuilderOpen}
      armedBuildableId={armedBuildableId}
      armedSpawnTarget={armedSpawnTarget}
      selectedStructureId={selectedStructureId}
      movingStructureId={movingStructureId}
      builderGridSize={builderGridSize}
      builderChainSnapEnabled={builderChainSnapEnabled}
      builderRotationY={builderRotationY}
      builderWireframeAll={builderWireframeAll}
      preload={preload}
      disconnectedMessage={room.disconnectedMessage}
      savedPlayerName={room.savedPlayerName}
      isRejoining={room.isRejoining}
      rejoinError={room.rejoinError}
      onRetryPreload={preload.retry}
      onToggleReady={handleToggleReady}
      onSetGameSettings={room.setGameSettings}
      onKickPlayer={room.kickPlayer}
      onStartWaveEarly={room.startWaveEarly}
      onHarvestResource={(nodeId) => room.harvestResource(nodeId)}
      onHarvestHoldStart={handleHarvestHoldStart}
      onHarvestHoldStop={handleHarvestHoldStop}
      onToggleInventory={handleToggleInventory}
      onToggleBuilder={handleToggleBuilder}
      onSelectBuildable={handleSelectBuildable}
      onSelectSpawnTarget={handleSelectSpawnTarget}
      onTriggerPlaygroundAction={handleTriggerPlaygroundAction}
      onSetBuilderGridSize={setBuilderGridSize}
      onToggleBuilderChainSnap={() => setBuilderChainSnapEnabled((prev) => !prev)}
      onToggleBuilderWireframeAll={() => setBuilderWireframeAll((prev) => !prev)}
      onBuilderRotate={handleBuilderRotate}
      onBuilderConfirmPlace={handleBuilderConfirmPlace}
      onBuilderConfirmSpawn={handleBuilderConfirmSpawn}
      onBuilderSelectStructure={handleBuilderSelectStructure}
      onBuilderStartMoveSelected={handleBuilderStartMoveSelected}
      onBuilderDeleteSelected={handleBuilderDeleteSelected}
      onBuilderClearAll={handleBuilderClearAll}
      onBuilderCancelAction={handleBuilderCancelAction}
      onSendChat={room.sendChatMessage}
      onEquipFromInventory={room.equipFromInventory}
      onUnequipSlot={room.unequipSlot}
      onDropItem={room.dropItem}
      onPickupItem={(itemId) => room.pickupItem(itemId)}
      onOpenLoot={handleOpenLoot}
      onCloseLoot={handleCloseLoot}
      onLootPlayer={room.lootPlayer}
      onAttackStart={() => handleAttackPhase('start')}
      onAttackRelease={() => handleAttackPhase('release')}
      onStartMatch={room.startMatch}
      onResetMatch={room.resetMatch}
      onLeave={() => {
        void room.leaveRoom();
      }}
      onRejoin={(name) => {
        void room.rejoinWithName(name);
      }}
      onBackToLobbies={room.backToLobbies}
    />
  );
}
