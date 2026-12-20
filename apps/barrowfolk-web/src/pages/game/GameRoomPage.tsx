import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import type { PlayerInputPayload, WeaponType } from '@average.dev/barrowfolk-shared';
import { DEFAULT_ISOMETRIC_CAMERA_YAW } from '../../components/arena/FollowCamera';
import { useAssetPreloader } from '../../hooks/useAssetPreloader';
import { useGameRoom } from '../../hooks/useGameRoom';
import { usePlayerControls } from '../../hooks/usePlayerControls';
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
  const [lootingSessionId, setLootingSessionId] = useState<string | null>(null);
  const localAimYawRef = useRef<number | null>(null);
  const cameraYawRef = useRef<number>(DEFAULT_ISOMETRIC_CAMERA_YAW);
  const latestKeysRef = useRef<PlayerInputPayload>({ ...EMPTY_KEYS });

  // Inform server as soon as assets finish preloading while in lobby.
  const { setReadyState, isConnected, phase, localPlayer } = room;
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
  }, [phase]);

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
    setIsInventoryOpen((prev) => !prev);
  }, []);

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

  const handleAttackPhase = useCallback(
    (attackPhase: 'start' | 'release') => {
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

  // Keep movement, attacks, and E pickup/loot active even while drawers are open.
  usePlayerControls(isInMatch, handlePlayerInput, {
    onAttack: handleAttackPhase,
    onSelectWeapon: handleSelectWeapon,
    onPickup: handleInteract,
    onEscape: handleCloseLoot,
    onToggleInventory: handleToggleInventory,
    pickupEnabled: canLootInCurrentPhase,
    inventoryToggleEnabled: isInMatch,
  });

  return (
    <GameRoomView
      roomId={room.roomId}
      lobbyName={room.lobbyName}
      phase={room.phase}
      countdownSeconds={room.countdownSeconds}
      winnerSessionId={room.winnerSessionId}
      maxPlayers={room.maxPlayers}
      arenaSize={room.arenaSize}
      players={room.players}
      items={room.items}
      nearbyPickup={room.nearbyPickup}
      nearbyLootablePlayer={room.nearbyLootablePlayer}
      lootingPlayer={lootingPlayer}
      projectiles={room.projectiles}
      localPlayer={room.localPlayer}
      playersRef={room.playersRef}
      projectilesRef={room.projectilesRef}
      localAimYawRef={localAimYawRef}
      cameraYawRef={cameraYawRef}
      onAimChange={handleAimChange}
      onCameraYawChange={handleCameraYawChange}
      messages={room.messages}
      localSessionId={room.localSessionId}
      isHost={room.isHost}
      isConnected={room.isConnected}
      isInventoryOpen={isInventoryOpen}
      preload={preload}
      disconnectedMessage={room.disconnectedMessage}
      savedPlayerName={room.savedPlayerName}
      isRejoining={room.isRejoining}
      rejoinError={room.rejoinError}
      onRetryPreload={preload.retry}
      onToggleReady={handleToggleReady}
      onToggleInventory={handleToggleInventory}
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
