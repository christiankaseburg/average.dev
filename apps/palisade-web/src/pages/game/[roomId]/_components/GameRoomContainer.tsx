import { CombatWeaponBar } from '../../../../components/combat/CombatWeaponBar';
import { PalisadeCanvas } from '../../../../components/scene/PalisadeCanvas';
import { PalisadeViewportProvider } from '../../../../context/PalisadeViewportContext';
import { GameRoomView } from './GameRoomView';
import { useGameRoom } from './useGameRoom';

export interface GameRoomContainerProps {
  roomId: string;
}

export function GameRoomContainer({ roomId }: GameRoomContainerProps) {
  const room = useGameRoom(roomId);
  const { uiSnapshot } = room.viewport;

  return (
    <PalisadeViewportProvider controller={room.viewport}>
      <GameRoomView
        status={room.state.status}
        roomId={room.roomId}
        gameName={room.state.gameName}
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
        weaponBarSlot={
          <CombatWeaponBar
            activeStyle={room.localWeaponStyle}
            disabled={room.buildMode.isBuildMode}
            onSelectStyle={room.handleSelectWeaponStyle}
          />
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
