import { useState } from 'react';
import { Box, Button, Heading, Stack, Text } from '@chakra-ui/react';
import type { CharacterBuildType } from '@average.dev/palisade-shared';
import { BuildChoiceCards } from '../../../../components/combat/BuildChoiceCards';
import { CombatWeaponBar } from '../../../../components/combat/CombatWeaponBar';
import { EliminatedOverlay } from '../../../../components/combat/EliminatedOverlay';
import { PlayerHealthHud } from '../../../../components/combat/PlayerHealthHud';
import { PalisadeCanvas } from '../../../../components/scene/PalisadeCanvas';
import { PalisadeViewportProvider } from '../../../../context/PalisadeViewportContext';
import { GameRoomView } from './GameRoomView';
import { RoomLobbyScreen } from './RoomLobbyScreen';
import { useGameRoom } from './useGameRoom';

export interface GameRoomContainerProps {
  roomId: string;
}

export function GameRoomContainer({ roomId }: GameRoomContainerProps) {
  const room = useGameRoom(roomId);
  const { uiSnapshot } = room.viewport;
  const [lateJoinBuild, setLateJoinBuild] = useState<CharacterBuildType>('regular');

  if (room.state.status === 'connected' && room.state.phase === 'lobby') {
    return (
      <RoomLobbyScreen
        roomId={room.roomId}
        gameName={room.state.gameName}
        players={room.state.lobbyPlayers}
        localSessionId={room.localSessionId}
        hostSessionId={room.state.hostSessionId}
        onSetReady={room.handleLobbyReady}
        onStartGame={room.handleLobbyStart}
        onTransferLeader={room.handleTransferLeader}
        onKickPlayer={room.handleKickPlayer}
        onLeaveLobby={() => void room.handleLeaveGame()}
      />
    );
  }

  const localHp = room.localPlayer?.hp ?? 100;
  const localMaxHp = room.localPlayer?.maxHp ?? 100;
  const localAlive = room.localPlayer?.alive ?? true;
  const showDowned =
    room.state.status === 'connected' &&
    room.state.phase === 'playing' &&
    Boolean(room.localPlayer?.hasChosenBuild) &&
    !localAlive &&
    localHp <= 0;

  const lateJoinModal = room.needsBuildChoice ? (
    <Box
      role="dialog"
      aria-label="Choose your build to enter the match"
      position="fixed"
      inset={0}
      zIndex={45}
      display="flex"
      alignItems="center"
      justifyContent="center"
      bg="rgba(10, 11, 14, 0.72)"
      backdropFilter="blur(6px)"
      p={4}
    >
      <Stack
        gap={5}
        maxW="lg"
        w="full"
        p={6}
        borderRadius="2xl"
        bg="rgba(29, 31, 34, 0.96)"
        borderWidth="1px"
        borderColor="whiteAlpha.200"
      >
        <Stack gap={1}>
          <Heading as="h2" size="lg" color="stone.50">
            Choose Your Build
          </Heading>
          <Text fontSize="sm" color="stone.300">
            This match is already underway. Pick your class before spawning in.
          </Text>
        </Stack>
        <BuildChoiceCards
          selectedBuild={lateJoinBuild}
          onSelectBuild={setLateJoinBuild}
        />
        <Button
          size="lg"
          bg="meadow.500"
          color="white"
          onClick={() => room.handleLobbyReady(lateJoinBuild, true)}
        >
          Spawn Into Match
        </Button>
      </Stack>
    </Box>
  ) : null;

  return (
    <PalisadeViewportProvider controller={room.viewport}>
      <GameRoomView
        status={room.state.status}
        roomId={room.roomId}
        gameName={room.state.gameName}
        mapName={room.activeMap.name}
        mapSize={room.activeMap.playableSize}
        gameMode={room.state.gameMode}
        debugPingMs={room.localPlayer?.pingMs ?? null}
        shareUrl={room.shareUrl}
        players={room.state.players}
        placedCount={room.state.structures.length}
        buildCatalog={room.buildCatalog}
        selectedStructureId={room.buildMode.selectedStructureId}
        selectedPlacedStructureId={room.buildMode.selectedPlacedStructureId}
        buildRotationDeg={room.buildMode.rotationDeg}
        chatMessages={room.state.chatMessages}
        localPlayerName={room.localPlayerName}
        chatFilter={room.state.chatFilter}
        unreadChatCount={room.state.unreadChatCount}
        error={room.state.error}
        buildNotice={room.state.notice}
        preload={room.preload}
        copied={room.state.copied}
        cameraMode={uiSnapshot.cameraMode}
        cameraCapabilities={uiSnapshot.cameraCapabilities}
        isPointerLocked={uiSnapshot.isPointerLocked}
        isBuildMode={room.buildMode.isBuildMode}
        isChatOpen={room.state.isChatOpen}
        canDeleteSelectedStructure={room.buildMode.canDeleteSelectedStructure}
        healthBarSlot={
          <PlayerHealthHud
            hp={localHp}
            maxHp={localMaxHp}
            buildType={room.localBuildType}
            alive={localAlive}
          />
        }
        weaponBarSlot={
          <CombatWeaponBar
            buildType={room.localBuildType}
            activeStyle={room.localWeaponStyle}
            selectedProjectileId={room.localProjectileId}
            disabled={room.buildMode.isBuildMode || !localAlive || room.needsBuildChoice}
            onSelectStyle={room.handleSelectWeaponStyle}
            onSelectProjectile={room.handleSelectProjectile}
          />
        }
        overlaySlot={
          <>
            {lateJoinModal}
            <EliminatedOverlay
              visible={showDowned}
              canResetRound={room.isLeader}
              onRespawn={room.handleRespawn}
              onResetRound={room.handleResetRound}
            />
          </>
        }
        viewport={
          <PalisadeCanvas
            ariaLabel="Palisade game viewport"
            movementInputProvider={room.getMovementInput}
          />
        }
        onRetryPreload={room.preload.retry}
        onToggleBuildMode={room.buildMode.toggleBuildMode}
        onSelectStructure={room.buildMode.selectStructure}
        onRotateBuild={room.buildMode.rotate}
        onDeleteSelectedStructure={room.buildMode.deleteSelectedStructure}
        onToggleChat={room.handleToggleChat}
        onChangeChatFilter={room.handleChangeChatFilter}
        onSendChatMessage={room.handleSendChatMessage}
        onChangeCameraMode={room.handleChangeCameraMode}
        onCopyShareLink={() => void room.handleCopyShareLink()}
        onLeaveGame={() => void room.handleLeaveGame()}
        onResetCamera={room.handleResetCamera}
        onBackToLobby={room.handleBackToLobby}
      />
    </PalisadeViewportProvider>
  );
}
