import { GameRoomView } from './GameRoomView';
import { useGameRoom } from './useGameRoom';

export interface GameRoomContainerProps {
  roomId: string;
}

export function GameRoomContainer({ roomId }: GameRoomContainerProps) {
  const room = useGameRoom(roomId);

  return (
    <GameRoomView
      status={room.state.status}
      roomId={room.roomId}
      gameName={room.state.gameName}
      shareUrl={room.shareUrl}
      players={room.state.players}
      structures={room.state.structures}
      buildCatalog={room.buildCatalog}
      isBuildMode={room.buildMode.isBuildMode}
      selectedStructureId={room.buildMode.selectedStructureId}
      buildRotationDeg={room.buildMode.rotationDeg}
      onToggleBuildMode={room.buildMode.toggleBuildMode}
      onSelectStructure={room.buildMode.selectStructure}
      onRotateBuild={room.buildMode.rotate}
      error={room.state.error}
      copied={room.state.copied}
      resetCameraSeq={room.state.resetCameraSeq}
      cameraMode={room.state.cameraMode}
      isPointerLocked={room.isPointerLocked}
      onChangeCameraMode={room.handleChangeCameraMode}
      onPointerLockChange={room.handlePointerLockChange}
      onEngineReady={room.handleEngineReady}
      movementInputProvider={room.getMovementInput}
      onCopyShareLink={() => void room.handleCopyShareLink()}
      onLeaveGame={() => void room.handleLeaveGame()}
      onResetCamera={room.handleResetCamera}
      onBackToLobby={room.handleBackToLobby}
    />
  );
}
