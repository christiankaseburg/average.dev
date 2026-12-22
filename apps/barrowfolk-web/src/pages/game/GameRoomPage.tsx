import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  BUILDER_CONSTANTS,
  canUseWeaponWithLoadout,
  getGameModeDefinition,
  normalizeBuilderAngle,
  type PlayerInputPayload,
  type PlaygroundQuickAction,
  type WeaponType,
} from '@average.dev/barrowfolk-shared';
import { DEFAULT_ISOMETRIC_CAMERA_YAW } from '../../components/arena/FollowCamera';
import { useAssetPreloader } from '../../hooks/useAssetPreloader';
import { useGameRoom } from '../../hooks/useGameRoom';
import { usePlayerControls } from '../../hooks/usePlayerControls';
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
  const bowWarningTimerRef = useRef<number | null>(null);
  const harvestHoldingRef = useRef(false);
  const localAimYawRef = useRef<number | null>(null);
  const cameraYawRef = useRef<number>(DEFAULT_ISOMETRIC_CAMERA_YAW);
  const latestKeysRef = useRef<PlayerInputPayload>({ ...EMPTY_KEYS });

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

  const handlePlayerInput = useCallback(
    (input: PlayerInputPayload) => {
      latestKeysRef.current = input;
      const aimRotationY = localAimYawRef.current;
      room.sendPlayerInput({
        ...input,
        cameraYaw: cameraYawRef.current,
        ...(aimRotationY !== null ? { aimRotationY } : {}),
      });
    },
    [room]
  );

  const isInMatch = room.isConnected && room.phase === 'playing';

  const handleAimChange = useCallback(
    (yaw: number) => {
      localAimYawRef.current = yaw;
      if (!isInMatch) return;
      room.sendPlayerInput({
        ...latestKeysRef.current,
        cameraYaw: cameraYawRef.current,
        aimRotationY: yaw,
      });
    },
    [isInMatch, room]
  );

  const handleCameraYawChange = useCallback(
    (yaw: number) => {
      cameraYawRef.current = yaw;
      if (!isInMatch) return;
      const aimRotationY = localAimYawRef.current;
      room.sendPlayerInput({
        ...latestKeysRef.current,
        cameraYaw: yaw,
        ...(aimRotationY !== null ? { aimRotationY } : {}),
      });
    },
    [isInMatch, room]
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

  const handleAttackPhase = useCallback(
    (attackPhase: 'start' | 'release') => {
      const local = room.localPlayer;
      if (
        attackPhase === 'start' &&
        local &&
        !canUseWeaponWithLoadout(local.weapon, local.equipment)
      ) {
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
      room.sendAttack({ phase: attackPhase, aimRotationY });
    },
    [room]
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

  useEffect(() => {
    if (!harvestHoldingRef.current) return;
    if (
      !room.isConnected ||
      room.phase !== 'playing' ||
      !room.localPlayer?.isAlive ||
      !room.nearbyResourceNode
    ) {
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
    pickupEnabled: canLootInCurrentPhase,
    inventoryToggleEnabled: isInMatch,
    builderToggleEnabled: isInMatch && canBuild,
    builderActive: isInMatch && canBuild && isBuilderOpen,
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
      onAimChange={handleAimChange}
      onCameraYawChange={handleCameraYawChange}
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
