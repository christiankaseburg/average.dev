import { memo, useEffect, useState, useSyncExternalStore } from 'react';
import { Box, Stack, Text } from '@chakra-ui/react';
import {
  DEFAULT_FALLBACK_REGULAR_BUILD,
  getSkillDefinition,
  toPlayerBuildPayload,
  type PlayerBuild,
  type PlayerBoxSnapshot,
  type PlayerBuildPayload,
} from '@average.dev/palisade-shared';
import { useNavigate } from 'react-router-dom';
import { BuildSelectorCards } from '../../../../components/builds/BuildSelectorCards';
import { JoinBuildSelectModal } from '../../../../components/builds/JoinBuildSelectModal';
import { CombatWeaponBar } from '../../../../components/combat/CombatWeaponBar';
import { EliminatedOverlay } from '../../../../components/combat/EliminatedOverlay';
import { PlayerHealthHud } from '../../../../components/combat/PlayerHealthHud';
import { DuelBoutBanner } from '../../../../components/duel/DuelBoutBanner';
import { DuelScoreboardModal } from '../../../../components/duel/DuelScoreboardModal';
import { DuelStatusHud } from '../../../../components/duel/DuelStatusHud';
import { InteractionPromptHud } from '../../../../components/interactions/InteractionPromptHud';
import { GamePauseMenu } from '../../../../components/scene/GamePauseMenu';
import { MobileLandscapeGate } from '../../../../components/scene/MobileLandscapeGate';
import { MobileTouchOverlay } from '../../../../components/scene/MobileTouchOverlay';
import { GameCanvas } from '../../../../components/scene/GameCanvas';
import { usePerformanceDebug } from '../../../../components/scene/usePerformanceDebug';
import { MatchOutcomeOverlay } from '../../../../components/survivor/MatchOutcomeOverlay';
import { WaveStatusHud } from '../../../../components/survivor/WaveStatusHud';
import { Button, Panel } from '../../../../components/ui';
import { ViewportProvider } from '../../../../context/ViewportContext';
import { useGameSession } from '../../../../context/GameSessionContext';
import { useIsTouchDevice } from '../../../../hooks/useIsTouchDevice';
import type { RoomBridge } from '../../../../network/RoomBridge';
import { getDefaultBuild, useAccountBuilds } from '../../../../preferences/buildsStore';
import {
  updateUserSettings,
  useUserSettings,
  type ScoreboardInputMode,
} from '../../../../preferences/userSettingsStore';
import { isEditableTarget } from '../../../../utils/dom';
import { GameRoomView } from './GameRoomView';
import { RoomLobbyScreen } from './RoomLobbyScreen';
import { useGameRoom } from './useGameRoom';

export interface GameRoomContainerProps {
  roomId: string;
}

const RoomWaveStatusHud = memo(function RoomWaveStatusHud({
  bridge,
  isLeader,
  onStartWaveEarly,
}: {
  bridge: RoomBridge;
  isLeader: boolean;
  onStartWaveEarly: () => void;
}) {
  const wave = useSyncExternalStore(
    bridge.subscribeWave,
    bridge.getWaveSnapshot,
    bridge.getWaveSnapshot
  );
  if (wave.wavePhase === 'idle') {
    return null;
  }
  return (
    <WaveStatusHud
      baseHp={wave.baseHp}
      baseMaxHp={wave.baseMaxHp}
      enemiesRemaining={wave.enemiesRemaining}
      isLeader={isLeader}
      waveNumber={wave.waveNumber}
      wavePhase={wave.wavePhase}
      waveTimerSeconds={wave.waveTimerSeconds}
      onStartWaveEarly={onStartWaveEarly}
    />
  );
});

const RoomDuelStatusHud = memo(function RoomDuelStatusHud({
  bridge,
  players,
  isSpectating,
  scoreboardInputMode,
  onOpenScoreboard,
}: {
  bridge: RoomBridge;
  players: readonly PlayerBoxSnapshot[];
  isSpectating: boolean;
  scoreboardInputMode: ScoreboardInputMode;
  onOpenScoreboard: () => void;
}) {
  const duel = useSyncExternalStore(
    bridge.subscribeDuel,
    bridge.getDuelSnapshot,
    bridge.getDuelSnapshot
  );
  return (
    <DuelStatusHud
      duel={duel}
      isSpectating={isSpectating}
      players={players}
      scoreboardInputMode={scoreboardInputMode}
      onOpenScoreboard={onOpenScoreboard}
    />
  );
});

const RoomDuelOverlays = memo(function RoomDuelOverlays({
  bridge,
  players,
  localSessionId,
  isScoreboardOpen,
  scoreboardInputMode,
  onChangeScoreboardInputMode,
  onCloseScoreboard,
}: {
  bridge: RoomBridge;
  players: readonly PlayerBoxSnapshot[];
  localSessionId: string;
  isScoreboardOpen: boolean;
  scoreboardInputMode: ScoreboardInputMode;
  onChangeScoreboardInputMode: (mode: ScoreboardInputMode) => void;
  onCloseScoreboard: () => void;
}) {
  const duel = useSyncExternalStore(
    bridge.subscribeDuel,
    bridge.getDuelSnapshot,
    bridge.getDuelSnapshot
  );
  return (
    <>
      <DuelBoutBanner duel={duel} players={players} />
      <DuelScoreboardModal
        duel={duel}
        inputMode={scoreboardInputMode}
        isOpen={isScoreboardOpen}
        localSessionId={localSessionId}
        players={players}
        onChangeInputMode={onChangeScoreboardInputMode}
        onClose={onCloseScoreboard}
      />
    </>
  );
});

export function GameRoomContainer({ roomId }: GameRoomContainerProps) {
  const navigate = useNavigate();
  const { activeRoom, playerName, setPlayerName } = useGameSession();
  const account = useAccountBuilds();
  const [hasPreconnectedRoom] = useState(
    () => Boolean(activeRoom && activeRoom.roomId === roomId)
  );
  const [confirmedJoinBuild, setConfirmedJoinBuild] = useState<PlayerBuildPayload | null>(
    null
  );
  const waitForJoinBuild = !hasPreconnectedRoom && !confirmedJoinBuild;

  const room = useGameRoom(roomId, {
    joinBuild: confirmedJoinBuild ?? undefined,
    waitForJoinBuild,
  });
  const { uiSnapshot } = room.viewport;
  const perfDebug = usePerformanceDebug(room.viewport.engine, true);
  const [lateJoinBuild, setLateJoinBuild] = useState<PlayerBuild>(() =>
    getDefaultBuild()
  );
  const [isScoreboardOpen, setIsScoreboardOpen] = useState(false);
  const { scoreboardInputMode } = useUserSettings();
  const isTouchLayout = useIsTouchDevice();
  const ping = useSyncExternalStore(
    room.bridge.subscribePing,
    room.bridge.getPingSnapshot,
    room.bridge.getPingSnapshot
  );

  useEffect(() => {
    if (
      room.state.gameMode !== 'duel' ||
      room.state.phase !== 'playing' ||
      typeof window === 'undefined'
    ) {
      setIsScoreboardOpen(false);
      return;
    }

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (isEditableTarget(event.target) || room.isPauseOpen || room.state.isChatOpen) {
        return;
      }
      if (event.key === 'Escape' && isScoreboardOpen) {
        event.preventDefault();
        event.stopPropagation();
        setIsScoreboardOpen(false);
        return;
      }
      if (event.key !== 'Tab') {
        return;
      }
      event.preventDefault();
      if (scoreboardInputMode === 'hold') {
        setIsScoreboardOpen(true);
      } else if (!event.repeat) {
        setIsScoreboardOpen((prev) => !prev);
      }
    };

    const handleKeyUp = (event: KeyboardEvent): void => {
      if (scoreboardInputMode === 'hold' && event.key === 'Tab') {
        setIsScoreboardOpen(false);
      }
    };

    const handleBlur = (): void => {
      if (scoreboardInputMode === 'hold') {
        setIsScoreboardOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [
    isScoreboardOpen,
    room.isPauseOpen,
    room.state.gameMode,
    room.state.isChatOpen,
    room.state.phase,
    scoreboardInputMode,
  ]);

  if (waitForJoinBuild) {
    return (
      <JoinBuildSelectModal
        builds={account.builds}
        defaultBuildId={account.defaultBuildId}
        initialPlayerName={playerName}
        roomId={roomId}
        onCancel={() => navigate('/game')}
        onConfirm={(nextName, buildPayload) => {
          setPlayerName(nextName);
          setConfirmedJoinBuild(buildPayload);
        }}
      />
    );
  }

  if (room.state.status === 'connected' && room.state.phase === 'lobby') {
    return (
      <RoomLobbyScreen
        defaultBuildId={account.defaultBuildId}
        gameMode={room.state.gameMode}
        gameName={room.state.gameName}
        hostSessionId={room.state.hostSessionId}
        localSessionId={room.localSessionId}
        mapId={room.state.mapId}
        maxPlayers={room.activeMap.maxPlayers}
        players={room.state.lobbyPlayers}
        roomId={room.roomId}
        savedBuilds={account.builds}
        onDisbandLobby={room.handleDisbandLobby}
        onKickPlayer={room.handleKickPlayer}
        onLeaveLobby={() => void room.handleLeaveGame()}
        onSetReady={room.handleLobbyReady}
        onStartGame={room.handleLobbyStart}
        onTransferLeader={room.handleTransferLeader}
        onUpdateSettings={room.handleUpdateLobbySettings}
      />
    );
  }

  const localHp = room.localPlayer?.hp ?? 100;
  const localMaxHp = room.localPlayer?.maxHp ?? 100;
  const localAlive = room.localPlayer?.alive ?? true;
  const isPlayingHudReady =
    room.state.status === 'connected' &&
    room.state.phase === 'playing' &&
    room.preload.status === 'ready';

  const lateJoinModal = room.needsBuildChoice ? (
    <Box
      alignItems="flex-start"
      aria-label="Choose your build to enter the match"
      aria-modal="true"
      backdropFilter="blur(6px)"
      bg="rgba(10, 11, 14, 0.72)"
      display="flex"
      inset={0}
      justifyContent="center"
      overflowY="auto"
      overscrollBehavior="contain"
      pb="max(1.5rem, env(safe-area-inset-bottom, 0px))"
      pl="max(1rem, env(safe-area-inset-left, 0px))"
      position="fixed"
      pr="max(1rem, env(safe-area-inset-right, 0px))"
      pt="max(2.25rem, env(safe-area-inset-top, 0px))"
      role="dialog"
      zIndex={45}
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
    >
      <Panel
        cornerStyle="meander"
        maxW="lg"
        my="auto"
        p={6}
        showLaurels={true}
        title="Choose Your Build"
        variant="stone"
        w="full"
      >
        <Stack gap={5}>
          <Text color="var(--palisade-text-muted)" fontSize="sm" textAlign="center">
            This match is already underway. Pick your build before spawning in.
          </Text>
          <BuildSelectorCards
            builds={account.builds}
            defaultBuildId={account.defaultBuildId}
            selectedBuildId={lateJoinBuild.id}
            onSelectBuild={setLateJoinBuild}
          />
          <Button
            size="lg"
            variant="gold"
            w="full"
            onClick={() => {
              const chosen =
                account.builds.find((b) => b.id === lateJoinBuild.id) ??
                DEFAULT_FALLBACK_REGULAR_BUILD;
              room.handleLobbyReady(
                chosen.classType,
                true,
                toPlayerBuildPayload(chosen)
              );
            }}
          >
            Spawn Into Match
          </Button>
        </Stack>
      </Panel>
    </Box>
  ) : null;

  return (
    <ViewportProvider controller={room.viewport}>
      <GameRoomView
        allowBuilding={room.modeCapabilities.allowBuilding}
        buildCatalog={room.buildCatalog}
        buildNotice={room.state.notice}
        buildRotationDeg={room.buildMode.rotationDeg}
        cameraCapabilities={uiSnapshot.cameraCapabilities}
        cameraMode={uiSnapshot.cameraMode}
        canDeleteSelectedStructure={room.buildMode.canDeleteSelectedStructure}
        chatFilter={room.state.chatFilter}
        chatMessages={room.state.chatMessages}
        connectionQuality={ping.connectionQuality}
        debugPingMs={ping.pingMs}
        error={room.state.error}
        gameName={room.state.gameName}
        healthBarSlot={
          <PlayerHealthHud
            alive={localAlive}
            buildType={room.localBuildType}
            hp={localHp}
            maxHp={localMaxHp}
            playerName={room.localPlayerName}
          />
        }
        isBuildMode={room.buildMode.isBuildMode}
        isChatOpen={room.state.isChatOpen}
        isPauseOpen={room.isPauseOpen}
        isPointerLocked={uiSnapshot.isPointerLocked}
        isTouchLayout={isTouchLayout}
        localPlayerName={room.localPlayerName}
        overlaySlot={
          <>
            <MobileLandscapeGate active={isPlayingHudReady} />
            {isPlayingHudReady &&
              localAlive &&
              !room.isLocalSpectating &&
              !room.isControlsLocked &&
              !room.needsBuildChoice &&
              !room.isPauseOpen &&
              !isScoreboardOpen &&
              !room.waveEnded && (
                <MobileTouchOverlay
                  allowBuilding={room.modeCapabilities.allowBuilding}
                  hasInteractable={Boolean(room.interaction.candidate)}
                  interactLabel={room.interaction.candidate?.verb ?? 'Use'}
                  isBuildMode={room.buildMode.isBuildMode}
                  isChatOpen={room.state.isChatOpen}
                  skillCooldownRemaining={room.skillCooldownRemaining}
                  specialSkillLabel={
                    room.localPlayer?.specialSkillId
                      ? (getSkillDefinition(room.localPlayer.specialSkillId)?.shortLabel ??
                        null)
                      : null
                  }
                  onCastSkill={room.handleCastSkill}
                  onInteract={room.interaction.triggerInteract}
                  onJump={room.handleJump}
                  onMoveVectorChange={room.handleTouchMoveChange}
                  onToggleBuildMode={room.buildMode.toggleBuildMode}
                />
              )}
            <InteractionPromptHud
              candidate={room.interaction.candidate}
              onInteract={room.interaction.triggerInteract}
            />
            {lateJoinModal}
            <GamePauseMenu
              cameraMode={uiSnapshot.cameraMode}
              copied={room.state.copied}
              gameName={room.state.gameName}
              isLeader={room.isLeader}
              isOpen={room.isPauseOpen}
              isPerfDebugOpen={perfDebug.isOpen}
              isTouchLayout={isTouchLayout}
              playerCount={room.state.players.length}
              roomId={room.roomId}
              onChangeCameraMode={room.handleChangeCameraMode}
              onCopyShareLink={() => void room.handleCopyShareLink()}
              onEndGame={room.handleEndGame}
              onLeaveGame={() => void room.handleLeaveGame()}
              onResume={room.handleResumeGame}
              onTogglePerfDebug={perfDebug.toggleOpen}
            />
            <EliminatedOverlay
              allowRespawn={room.modeCapabilities.allowPlayerRespawn}
              canResetRound={room.isLeader}
              visible={room.showDowned}
              onLeaveGame={() => void room.handleLeaveGame()}
              onResetRound={room.handleResetRound}
              onRespawn={room.handleRespawn}
            />
            {room.state.gameMode === 'duel' && room.state.phase === 'playing' && (
              <RoomDuelOverlays
                bridge={room.bridge}
                isScoreboardOpen={isScoreboardOpen}
                localSessionId={room.localSessionId}
                players={room.state.lobbyPlayers}
                scoreboardInputMode={scoreboardInputMode}
                onChangeScoreboardInputMode={(mode) =>
                  updateUserSettings({ scoreboardInputMode: mode })
                }
                onCloseScoreboard={() => setIsScoreboardOpen(false)}
              />
            )}
            {room.modeCapabilities.hasWaves && room.modeCapabilities.hasCenterBase && (
              <MatchOutcomeOverlay
                baseHp={room.state.baseHp}
                canResetRound={room.isLeader}
                waveNumber={room.state.waveNumber}
                wavePhase={room.state.wavePhase}
                onBackToLobby={room.handleBackToLobby}
                onResetRound={room.handleResetRound}
              />
            )}
          </>
        }
        perfDebug={perfDebug}
        placedCount={room.state.structures.length}
        preload={room.preload}
        roomId={room.roomId}
        selectedPlacedStructureId={room.buildMode.selectedPlacedStructureId}
        selectedStructureId={room.buildMode.selectedStructureId}
        status={room.state.status}
        unreadChatCount={room.state.unreadChatCount}
        topCenterSlot={
          room.modeCapabilities.hasWaves && room.state.phase === 'playing' ? (
            <RoomWaveStatusHud
              bridge={room.bridge}
              isLeader={room.isLeader}
              onStartWaveEarly={room.handleEarlyStartWave}
            />
          ) : room.state.gameMode === 'duel' && room.state.phase === 'playing' ? (
            <RoomDuelStatusHud
              bridge={room.bridge}
              isSpectating={room.isLocalSpectating}
              players={room.state.lobbyPlayers}
              scoreboardInputMode={scoreboardInputMode}
              onOpenScoreboard={() => setIsScoreboardOpen(true)}
            />
          ) : undefined
        }
        viewport={
          <GameCanvas
            ariaLabel="Palisade game viewport"
            movementInputProvider={room.getMovementInput}
          />
        }
        weaponBarSlot={
          <CombatWeaponBar
            activeWeaponId={room.localWeaponId}
            allowedWeaponIds={room.localPlayer?.loadoutWeaponIds}
            buildType={room.localBuildType}
            disabled={
              room.buildMode.isBuildMode ||
              !localAlive ||
              room.isLocalSpectating ||
              room.isControlsLocked ||
              room.needsBuildChoice ||
              room.isPauseOpen ||
              isScoreboardOpen
            }
            isTouchLayout={isTouchLayout}
            skillCooldownRemaining={room.skillCooldownRemaining}
            specialSkillId={room.localPlayer?.specialSkillId ?? null}
            onCastSkill={room.handleCastSkill}
            onSelectWeapon={room.handleSelectWeapon}
          />
        }
        onBackToLobby={room.handleBackToLobby}
        onChangeCameraMode={room.handleChangeCameraMode}
        onChangeChatFilter={room.handleChangeChatFilter}
        onDeleteSelectedStructure={room.buildMode.deleteSelectedStructure}
        onOpenPauseMenu={room.handleOpenPauseMenu}
        onResetCamera={room.handleResetCamera}
        onRetryPreload={room.preload.retry}
        onRotateBuild={room.buildMode.rotate}
        onSelectStructure={room.buildMode.selectStructure}
        onSendChatMessage={room.handleSendChatMessage}
        onToggleBuildMode={room.buildMode.toggleBuildMode}
        onToggleChat={room.handleToggleChat}
      />
    </ViewportProvider>
  );
}
