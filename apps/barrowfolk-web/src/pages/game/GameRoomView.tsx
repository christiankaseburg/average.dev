import { useState, type FormEvent, type RefObject } from 'react';
import {
  Box,
  Button,
  chakra,
  Flex,
  Heading,
  HStack,
  Input,
  Stack,
  Text,
} from '@chakra-ui/react';
import {
  getGameModeDefinition,
  type ArenaItemSnapshot,
  type ChatMessagePayload,
  type DropItemPayload,
  type GameType,
  type GearSlotId,
  type LootPlayerPayload,
  type MatchPhase,
  type NpcSnapshot,
  type PlacedStructureSnapshot,
  type PlayerSnapshot,
  type PlaygroundQuickAction,
  type ProjectileSnapshot,
  type ResourceNodeSnapshot,
  type SetGameSettingsPayload,
  type WavePhase,
} from '@average.dev/barrowfolk-shared';
import { ArenaScene } from '../../components/arena/ArenaScene';
import type { TouchLookDelta } from '../../components/arena/FollowCamera';
import { MobileTouchOverlay } from '../../components/arena/MobileTouchOverlay';
import type { WorldMoveTarget } from '../../components/arena/MoveTargetMarker';
import {
  DEFAULT_CAMERA_PERSPECTIVE,
  type CameraPerspective,
} from '../../components/arena/camera/perspectiveConfig';
import type { AssetPreloadState } from '../../hooks/useAssetPreloader';
import {
  INPUT_STYLES,
  PRIMARY_BUTTON_STYLES,
  SECONDARY_BUTTON_STYLES,
  UI_BORDER,
  UI_SURFACE,
  UI_TEXT,
} from '../../theme/uiTokens';
import { BuilderPanel, type PlaygroundSpawnTarget } from './BuilderPanel';
import { GameHudOverlay } from './GameHudOverlay';
import { InventoryPanel } from './InventoryPanel';
import { LootPlayerPanel } from './LootPlayerPanel';
import { OtsCrosshair } from './OtsCrosshair';
import { WaitingLobbyView } from './WaitingLobbyView';

export interface GameRoomViewProps {
  roomId: string;
  lobbyName: string;
  gameType: GameType;
  phase: MatchPhase;
  countdownSeconds: number;
  waveNumber: number;
  wavePhase: WavePhase;
  waveTimerSeconds: number;
  zombiesRemaining: number;
  winnerSessionId: string;
  maxPlayers: number;
  arenaSize: number;
  players: PlayerSnapshot[];
  items: ArenaItemSnapshot[];
  nearbyPickup: ArenaItemSnapshot | null;
  nearbyLootablePlayer: PlayerSnapshot | null;
  nearbyResourceNode: ResourceNodeSnapshot | null;
  lootingPlayer: PlayerSnapshot | null;
  projectiles: ProjectileSnapshot[];
  structures: PlacedStructureSnapshot[];
  resourceNodes: ResourceNodeSnapshot[];
  npcs: NpcSnapshot[];
  localPlayer: PlayerSnapshot | null;
  playersRef: RefObject<Map<string, PlayerSnapshot>>;
  projectilesRef: RefObject<Map<string, ProjectileSnapshot>>;
  npcsRef: RefObject<Map<string, NpcSnapshot>>;
  localAimYawRef?: RefObject<number | null>;
  cameraYawRef?: RefObject<number>;
  perspective?: CameraPerspective;
  otsShoulderSide?: 1 | -1;
  isAdsActive?: boolean;
  pointerLockEnabled?: boolean;
  isPointerLocked?: boolean;
  isTouchDevice?: boolean;
  moveTarget?: WorldMoveTarget | null;
  pendingHarvestNodeId?: string | null;
  touchLookDeltaRef?: RefObject<TouchLookDelta>;
  touchAimYawRef?: RefObject<number | null>;
  onAimChange?: (yaw: number) => void;
  onCameraYawChange?: (yaw: number) => void;
  onSelectPerspective?: (perspective: CameraPerspective) => void;
  onPointerLockChange?: (locked: boolean) => void;
  onAdsChange?: (active: boolean) => void;
  onSwapShoulder?: () => void;
  onSetMoveTarget?: (target: WorldMoveTarget) => void;
  onClickResourceNode?: (node: ResourceNodeSnapshot) => void;
  onTouchMoveChange?: (moveX: number, moveZ: number) => void;
  onTouchJumpChange?: (pressed: boolean) => void;
  onInteractStart?: () => void;
  onInteractEnd?: () => void;
  messages: ChatMessagePayload[];
  localSessionId: string;
  isHost: boolean;
  isConnected: boolean;
  bowWarning?: string | null;
  isInventoryOpen: boolean;
  isBuilderOpen: boolean;
  armedBuildableId: string | null;
  armedSpawnTarget?: PlaygroundSpawnTarget | null;
  selectedStructureId: string | null;
  movingStructureId: string | null;
  builderGridSize: number | null;
  builderChainSnapEnabled: boolean;
  builderRotationY: number;
  builderWireframeAll: boolean;
  preload: AssetPreloadState;
  disconnectedMessage: string | null;
  savedPlayerName: string;
  isRejoining: boolean;
  rejoinError: string | null;
  onRetryPreload: () => void;
  onToggleReady: () => void;
  onSetGameSettings: (payload: SetGameSettingsPayload) => void;
  onKickPlayer: (targetSessionId: string) => void;
  onStartWaveEarly: () => void;
  onHarvestResource: (nodeId: string) => void;
  onHarvestHoldStart?: (nodeId: string) => void;
  onHarvestHoldStop?: () => void;
  onToggleInventory: () => void;
  onToggleBuilder: () => void;
  onSelectBuildable: (buildableId: string | null) => void;
  onSelectSpawnTarget?: (target: PlaygroundSpawnTarget | null) => void;
  onTriggerPlaygroundAction?: (action: PlaygroundQuickAction) => void;
  onSetBuilderGridSize: (gridSize: number | null) => void;
  onToggleBuilderChainSnap: () => void;
  onToggleBuilderWireframeAll: () => void;
  onBuilderRotate: (direction: 1 | -1) => void;
  onBuilderConfirmPlace: (x: number, z: number, rotationY: number) => void;
  onBuilderConfirmSpawn?: (x: number, z: number) => void;
  onBuilderSelectStructure: (structureId: string | null) => void;
  onBuilderStartMoveSelected: () => void;
  onBuilderDeleteSelected: () => void;
  onBuilderClearAll: () => void;
  onBuilderCancelAction: () => void;
  onSendChat: (text: string) => void;
  onEquipFromInventory: (itemId: string) => void;
  onUnequipSlot: (slot: GearSlotId) => void;
  onDropItem: (payload: DropItemPayload) => void;
  onPickupItem: (itemId: string) => void;
  onOpenLoot: (sessionId: string) => void;
  onCloseLoot: () => void;
  onLootPlayer: (payload: LootPlayerPayload) => void;
  onAttackStart: () => void;
  onAttackRelease: () => void;
  onStartMatch: () => void;
  onResetMatch: () => void;
  onLeave: () => void;
  onRejoin: (playerName: string) => void;
  onBackToLobbies: () => void;
}

export function GameRoomView({
  roomId,
  lobbyName,
  gameType,
  phase,
  countdownSeconds,
  waveNumber,
  wavePhase,
  waveTimerSeconds,
  zombiesRemaining,
  winnerSessionId,
  maxPlayers,
  arenaSize,
  players,
  items,
  nearbyPickup,
  nearbyLootablePlayer,
  nearbyResourceNode,
  lootingPlayer,
  projectiles,
  structures,
  resourceNodes,
  npcs,
  localPlayer,
  playersRef,
  projectilesRef,
  npcsRef,
  localAimYawRef,
  cameraYawRef,
  perspective = DEFAULT_CAMERA_PERSPECTIVE,
  otsShoulderSide = 1,
  isAdsActive = false,
  pointerLockEnabled = false,
  isPointerLocked = false,
  isTouchDevice = false,
  moveTarget = null,
  pendingHarvestNodeId = null,
  touchLookDeltaRef,
  touchAimYawRef,
  onAimChange,
  onCameraYawChange,
  onSelectPerspective,
  onPointerLockChange,
  onAdsChange,
  onSwapShoulder,
  onSetMoveTarget,
  onClickResourceNode,
  onTouchMoveChange,
  onTouchJumpChange,
  onInteractStart,
  onInteractEnd,
  messages,
  localSessionId,
  isHost,
  isConnected,
  bowWarning = null,
  isInventoryOpen,
  isBuilderOpen,
  armedBuildableId,
  armedSpawnTarget = null,
  selectedStructureId,
  movingStructureId,
  builderGridSize,
  builderChainSnapEnabled,
  builderRotationY,
  builderWireframeAll,
  preload,
  disconnectedMessage,
  savedPlayerName,
  isRejoining,
  rejoinError,
  onRetryPreload,
  onToggleReady,
  onSetGameSettings,
  onKickPlayer,
  onStartWaveEarly,
  onHarvestResource,
  onHarvestHoldStart,
  onHarvestHoldStop,
  onToggleInventory,
  onToggleBuilder,
  onSelectBuildable,
  onSelectSpawnTarget,
  onTriggerPlaygroundAction,
  onSetBuilderGridSize,
  onToggleBuilderChainSnap,
  onToggleBuilderWireframeAll,
  onBuilderRotate,
  onBuilderConfirmPlace,
  onBuilderConfirmSpawn,
  onBuilderSelectStructure,
  onBuilderStartMoveSelected,
  onBuilderDeleteSelected,
  onBuilderClearAll,
  onBuilderCancelAction,
  onSendChat,
  onEquipFromInventory,
  onUnequipSlot,
  onDropItem,
  onPickupItem,
  onOpenLoot,
  onCloseLoot,
  onLootPlayer,
  onAttackStart,
  onAttackRelease,
  onStartMatch,
  onResetMatch,
  onLeave,
  onRejoin,
  onBackToLobbies,
}: GameRoomViewProps) {
  const [rejoinName, setRejoinName] = useState(savedPlayerName);

  const handleRejoinSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    onRejoin(rejoinName);
  };

  if (!isConnected) {
    return (
      <Flex w="100vw" h="100vh" align="center" justify="center" p={6}>
        <Box
          w="full"
          maxW="lg"
          p={{ base: 6, md: 8 }}
          borderRadius="2xl"
          border="1px solid"
          borderColor={UI_BORDER.subtle}
          bg={UI_SURFACE.panel}
          backdropFilter="blur(14px)"
        >
          <Stack gap={5}>
            <Stack gap={1}>
              <Heading
                as="h1"
                size="lg"
                fontFamily="var(--font-display)"
                letterSpacing="0.06em"
                color={UI_TEXT.heading}
              >
                {disconnectedMessage ? 'Connection Lost' : 'Join Lobby'}
              </Heading>
              <Text fontSize="sm" color={UI_TEXT.secondary}>
                {disconnectedMessage ??
                  `Enter your fighter name to join room ${roomId || '(unknown)'}.`}
              </Text>
            </Stack>

            {(rejoinError || disconnectedMessage) && (
              <Box
                role="alert"
                p={3}
                borderRadius="lg"
                border="1px solid"
                borderColor={UI_BORDER.danger}
                bg="rgba(127, 29, 29, 0.85)"
              >
                <Text fontSize="sm" color={UI_TEXT.danger}>
                  {rejoinError ?? disconnectedMessage}
                </Text>
              </Box>
            )}

            <chakra.form
              onSubmit={handleRejoinSubmit}
              display="flex"
              flexDirection="column"
              gap={4}
            >
              <Box>
                <chakra.label
                  htmlFor="rejoin-name-input"
                  display="block"
                  fontSize="xs"
                  fontWeight="700"
                  letterSpacing="0.06em"
                  textTransform="uppercase"
                  color={UI_TEXT.secondary}
                  mb={1.5}
                >
                  Fighter Name
                </chakra.label>
                <Input
                  id="rejoin-name-input"
                  placeholder="Enter your fighter name"
                  value={rejoinName}
                  maxLength={24}
                  onChange={(event) => setRejoinName(event.target.value)}
                  {...INPUT_STYLES}
                />
              </Box>

              <HStack gap={3}>
                <Button
                  type="submit"
                  {...PRIMARY_BUTTON_STYLES}
                  flex={1}
                  disabled={!roomId || !rejoinName.trim() || isRejoining}
                  loading={isRejoining}
                  loadingText="Joining..."
                >
                  Join Room
                </Button>
                <Button
                  type="button"
                  {...SECONDARY_BUTTON_STYLES}
                  onClick={onBackToLobbies}
                >
                  Back to Lobbies
                </Button>
              </HStack>
            </chakra.form>
          </Stack>
        </Box>
      </Flex>
    );
  }

  if (phase === 'lobby') {
    return (
      <WaitingLobbyView
        roomId={roomId}
        lobbyName={lobbyName}
        gameType={gameType}
        maxPlayers={maxPlayers}
        players={players}
        localPlayer={localPlayer}
        messages={messages}
        localSessionId={localSessionId}
        isHost={isHost}
        preload={preload}
        onRetryPreload={onRetryPreload}
        onToggleReady={onToggleReady}
        onSetGameSettings={onSetGameSettings}
        onKickPlayer={onKickPlayer}
        onSendChat={onSendChat}
        onStartMatch={onStartMatch}
        onLeave={onLeave}
      />
    );
  }

  const selectedStructure = selectedStructureId
    ? (structures.find((s) => s.id === selectedStructureId) ?? null)
    : null;
  const canBuild = getGameModeDefinition(gameType).builderMode !== 'disabled';
  const isAnyDrawerOpen = isInventoryOpen || (canBuild && isBuilderOpen) || Boolean(lootingPlayer);
  const hasNearbyInteractable = Boolean(
    nearbyPickup || nearbyLootablePlayer || nearbyResourceNode
  );
  const interactLabel = nearbyLootablePlayer
    ? 'Loot'
    : nearbyResourceNode
      ? nearbyResourceNode.resourceType === 'wood'
        ? 'Chop'
        : 'Mine'
      : 'Pick';

  return (
    <Box position="relative" w="100vw" h="100vh" overflow="hidden">
      <ArenaScene
        arenaSize={arenaSize}
        gameType={gameType}
        players={players}
        items={items}
        nearbyItemId={nearbyPickup?.id ?? null}
        nearbyLootSessionId={nearbyLootablePlayer?.sessionId ?? null}
        nearbyResourceNodeId={nearbyResourceNode?.id ?? null}
        pendingHarvestNodeId={pendingHarvestNodeId}
        projectiles={projectiles}
        structures={structures}
        resourceNodes={resourceNodes}
        npcs={npcs}
        localSessionId={localSessionId}
        playersRef={playersRef}
        projectilesRef={projectilesRef}
        npcsRef={npcsRef}
        localAimYawRef={localAimYawRef}
        cameraYawRef={cameraYawRef}
        perspective={perspective}
        otsShoulderSide={otsShoulderSide}
        isAdsActive={isAdsActive}
        pointerLockEnabled={pointerLockEnabled}
        isPointerLocked={isPointerLocked}
        moveTarget={moveTarget}
        touchLookDeltaRef={touchLookDeltaRef}
        touchAimYawRef={touchAimYawRef}
        isBuilderOpen={canBuild && isBuilderOpen}
        armedBuildableId={armedBuildableId}
        activeSpawnTarget={armedSpawnTarget}
        selectedStructureId={selectedStructureId}
        movingStructureId={movingStructureId}
        builderGridSize={builderGridSize}
        builderChainSnapEnabled={builderChainSnapEnabled}
        builderRotationY={builderRotationY}
        builderWireframeAll={builderWireframeAll}
        onAimChange={onAimChange}
        onCameraYawChange={onCameraYawChange}
        onPointerLockChange={onPointerLockChange}
        onAdsChange={onAdsChange}
        onSetMoveTarget={onSetMoveTarget}
        onClickResourceNode={onClickResourceNode}
        onAttackStart={onAttackStart}
        onAttackRelease={onAttackRelease}
        onBuilderConfirmPlace={onBuilderConfirmPlace}
        onBuilderConfirmSpawn={onBuilderConfirmSpawn}
        onBuilderSelectStructure={onBuilderSelectStructure}
        onBuilderCancelAction={onBuilderCancelAction}
      />
      <OtsCrosshair
        visible={perspective === 'ots' && phase === 'playing' && Boolean(localPlayer?.isAlive)}
        isPointerLocked={isPointerLocked}
        isAdsActive={isAdsActive}
        isTouchDevice={isTouchDevice}
        isDrawerOpen={isAnyDrawerOpen}
      />
      {isTouchDevice &&
        phase === 'playing' &&
        Boolean(localPlayer?.isAlive) &&
        !isAnyDrawerOpen &&
        cameraYawRef &&
        touchAimYawRef &&
        touchLookDeltaRef &&
        onTouchMoveChange &&
        onTouchJumpChange && (
          <MobileTouchOverlay
            perspective={perspective}
            cameraYawRef={cameraYawRef}
            touchAimYawRef={touchAimYawRef}
            touchLookDeltaRef={touchLookDeltaRef}
            isAdsActive={isAdsActive}
            hasNearbyInteractable={hasNearbyInteractable}
            interactLabel={interactLabel}
            onMoveVectorChange={onTouchMoveChange}
            onJumpChange={onTouchJumpChange}
            onAttackStart={onAttackStart}
            onAttackRelease={onAttackRelease}
            onAimChange={onAimChange}
            onAdsChange={onAdsChange}
            onSwapShoulder={onSwapShoulder}
            onInteractStart={onInteractStart}
            onInteractEnd={onInteractEnd}
          />
        )}
      <GameHudOverlay
        roomId={roomId}
        lobbyName={lobbyName}
        gameType={gameType}
        phase={phase}
        countdownSeconds={countdownSeconds}
        waveNumber={waveNumber}
        wavePhase={wavePhase}
        waveTimerSeconds={waveTimerSeconds}
        zombiesRemaining={zombiesRemaining}
        winnerSessionId={winnerSessionId}
        maxPlayers={maxPlayers}
        players={players}
        localPlayer={localPlayer}
        nearbyPickup={nearbyPickup}
        nearbyLootablePlayer={nearbyLootablePlayer}
        nearbyResourceNode={nearbyResourceNode}
        messages={messages}
        localSessionId={localSessionId}
        isHost={isHost}
        bowWarning={bowWarning}
        isInventoryOpen={isInventoryOpen}
        isBuilderOpen={isBuilderOpen}
        isLootOpen={Boolean(lootingPlayer)}
        placedStructureCount={structures.length}
        perspective={perspective}
        onSelectPerspective={onSelectPerspective}
        onToggleInventory={onToggleInventory}
        onToggleBuilder={onToggleBuilder}
        onOpenLoot={onOpenLoot}
        onPickupItem={onPickupItem}
        onHarvestResource={onHarvestResource}
        onHarvestHoldStart={onHarvestHoldStart}
        onHarvestHoldStop={onHarvestHoldStop}
        onStartWaveEarly={onStartWaveEarly}
        onSendChat={onSendChat}
        onResetMatch={onResetMatch}
        onLeave={onLeave}
      />
      {lootingPlayer && localPlayer && (
        <LootPlayerPanel
          targetPlayer={lootingPlayer}
          localPlayer={localPlayer}
          onLootPlayer={onLootPlayer}
          onClose={onCloseLoot}
        />
      )}
      {isInventoryOpen && localPlayer && (
        <InventoryPanel
          player={localPlayer}
          onEquipFromInventory={onEquipFromInventory}
          onUnequipSlot={onUnequipSlot}
          onDropItem={onDropItem}
          onClose={onToggleInventory}
        />
      )}
      {canBuild && isBuilderOpen && (
        <BuilderPanel
          gameType={gameType}
          playerResources={localPlayer?.resources}
          structures={structures}
          armedBuildableId={armedBuildableId}
          armedSpawnTarget={armedSpawnTarget}
          npcCount={npcs.filter((n) => n.isAlive).length}
          groundItemCount={items.length}
          selectedStructure={selectedStructure}
          movingStructureId={movingStructureId}
          gridSize={builderGridSize}
          chainSnapEnabled={builderChainSnapEnabled}
          manualRotationY={builderRotationY}
          wireframeAll={builderWireframeAll}
          onSelectBuildable={onSelectBuildable}
          onSelectSpawnTarget={onSelectSpawnTarget}
          onTriggerPlaygroundAction={onTriggerPlaygroundAction}
          onSetGridSize={onSetBuilderGridSize}
          onToggleChainSnap={onToggleBuilderChainSnap}
          onToggleWireframeAll={onToggleBuilderWireframeAll}
          onRotate={onBuilderRotate}
          onStartMoveSelected={onBuilderStartMoveSelected}
          onDeleteSelected={onBuilderDeleteSelected}
          onClearAll={onBuilderClearAll}
          onClose={onToggleBuilder}
        />
      )}
    </Box>
  );
}
