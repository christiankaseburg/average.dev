import { useEffect, useState } from 'react';
import { Box, Stack, Text } from '@chakra-ui/react';
import type { CharacterBuildType } from '@average.dev/palisade-shared';
import { BuildChoiceCards } from '../../../../components/combat/BuildChoiceCards';
import { CombatWeaponBar } from '../../../../components/combat/CombatWeaponBar';
import { EliminatedOverlay } from '../../../../components/combat/EliminatedOverlay';
import { PlayerHealthHud } from '../../../../components/combat/PlayerHealthHud';
import { InteractionPromptHud } from '../../../../components/interactions/InteractionPromptHud';
import { GamePauseMenu } from '../../../../components/scene/GamePauseMenu';
import { MobileLandscapeGate } from '../../../../components/scene/MobileLandscapeGate';
import { MobileTouchOverlay } from '../../../../components/scene/MobileTouchOverlay';
import { PalisadeCanvas } from '../../../../components/scene/PalisadeCanvas';
import { usePerformanceDebug } from '../../../../components/scene/usePerformanceDebug';
import { MatchOutcomeOverlay } from '../../../../components/survivor/MatchOutcomeOverlay';
import { WaveStatusHud } from '../../../../components/survivor/WaveStatusHud';
import { PalisadeButton, PalisadePanel } from '../../../../components/ui';
import { PalisadeViewportProvider } from '../../../../context/PalisadeViewportContext';
import { GameRoomView } from './GameRoomView';
import { RoomLobbyScreen } from './RoomLobbyScreen';
import { useGameRoom } from './useGameRoom';

export interface GameRoomContainerProps {
  roomId: string;
}

function detectTouchLayout(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(pointer: coarse)').matches;
}

export function GameRoomContainer({ roomId }: GameRoomContainerProps) {
  const room = useGameRoom(roomId);
  const { uiSnapshot } = room.viewport;
  const perfDebug = usePerformanceDebug(room.viewport.engine, true);
  const [lateJoinBuild, setLateJoinBuild] = useState<CharacterBuildType>('regular');
  const [isTouchLayout, setIsTouchLayout] = useState<boolean>(detectTouchLayout);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(pointer: coarse)');
    const handleChange = (): void => setIsTouchLayout(mq.matches);
    handleChange();
    mq.addEventListener?.('change', handleChange);
    return () => mq.removeEventListener?.('change', handleChange);
  }, []);

  if (room.state.status === 'connected' && room.state.phase === 'lobby') {
    return (
      <RoomLobbyScreen
        gameMode={room.state.gameMode}
        gameName={room.state.gameName}
        hostSessionId={room.state.hostSessionId}
        localSessionId={room.localSessionId}
        mapId={room.state.mapId}
        maxPlayers={room.activeMap.maxPlayers}
        players={room.state.lobbyPlayers}
        roomId={room.roomId}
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
      aria-label="Choose your build to enter the match"
      bg="rgba(10, 11, 14, 0.72)"
      backdropFilter="blur(6px)"
      display="flex"
      alignItems="center"
      justifyContent="center"
      inset={0}
      overflowY="auto"
      pt="max(1rem, env(safe-area-inset-top, 0px))"
      pr="max(1rem, env(safe-area-inset-right, 0px))"
      pb="max(1rem, env(safe-area-inset-bottom, 0px))"
      pl="max(1rem, env(safe-area-inset-left, 0px))"
      position="fixed"
      role="dialog"
      zIndex={45}
    >
      <PalisadePanel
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
            This match is already underway. Pick your class before spawning in.
          </Text>
          <BuildChoiceCards
            selectedBuild={lateJoinBuild}
            onSelectBuild={setLateJoinBuild}
          />
          <PalisadeButton
            size="lg"
            variant="gold"
            w="full"
            onClick={() => room.handleLobbyReady(lateJoinBuild, true)}
          >
            Spawn Into Match
          </PalisadeButton>
        </Stack>
      </PalisadePanel>
    </Box>
  ) : null;

  return (
    <PalisadeViewportProvider controller={room.viewport}>
      <GameRoomView
        buildCatalog={room.buildCatalog}
        buildNotice={room.state.notice}
        buildRotationDeg={room.buildMode.rotationDeg}
        cameraCapabilities={uiSnapshot.cameraCapabilities}
        cameraMode={uiSnapshot.cameraMode}
        canDeleteSelectedStructure={room.buildMode.canDeleteSelectedStructure}
        chatFilter={room.state.chatFilter}
        chatMessages={room.state.chatMessages}
        connectionQuality={room.localPlayer?.connectionQuality ?? 'good'}
        debugPingMs={room.localPlayer?.pingMs ?? null}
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
              !room.buildMode.isBuildMode &&
              localAlive &&
              !room.needsBuildChoice &&
              !room.isPauseOpen &&
              !room.waveEnded && (
                <MobileTouchOverlay
                  hasInteractable={Boolean(room.interaction.candidate)}
                  interactLabel={room.interaction.candidate?.verb ?? 'Use'}
                  isBuildMode={room.buildMode.isBuildMode}
                  isChatOpen={room.state.isChatOpen}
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
              canResetRound={room.isLeader}
              visible={room.showDowned}
              onLeaveGame={() => void room.handleLeaveGame()}
              onResetRound={room.handleResetRound}
              onRespawn={room.handleRespawn}
            />
            {room.state.gameMode === 'survivor' && (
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
        players={room.state.players}
        preload={room.preload}
        roomId={room.roomId}
        selectedPlacedStructureId={room.buildMode.selectedPlacedStructureId}
        selectedStructureId={room.buildMode.selectedStructureId}
        status={room.state.status}
        topCenterSlot={
          room.state.gameMode === 'survivor' &&
          room.state.phase === 'playing' &&
          room.state.wavePhase !== 'idle' ? (
            <WaveStatusHud
              baseHp={room.state.baseHp}
              baseMaxHp={room.state.baseMaxHp}
              enemiesRemaining={room.state.enemiesRemaining}
              isLeader={room.isLeader}
              waveNumber={room.state.waveNumber}
              wavePhase={room.state.wavePhase}
              waveTimerSeconds={room.state.waveTimerSeconds}
              onStartWaveEarly={room.handleEarlyStartWave}
            />
          ) : undefined
        }
        viewport={
          <PalisadeCanvas
            ariaLabel="Palisade game viewport"
            movementInputProvider={room.getMovementInput}
          />
        }
        weaponBarSlot={
          <CombatWeaponBar
            activeStyle={room.localWeaponStyle}
            buildType={room.localBuildType}
            disabled={
              room.buildMode.isBuildMode ||
              !localAlive ||
              room.needsBuildChoice ||
              room.isPauseOpen
            }
            isTouchLayout={isTouchLayout}
            selectedProjectileId={room.localProjectileId}
            onSelectProjectile={room.handleSelectProjectile}
            onSelectStyle={room.handleSelectWeaponStyle}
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
    </PalisadeViewportProvider>
  );
}