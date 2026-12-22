import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Badge,
  Box,
  Button,
  chakra,
  Flex,
  Heading,
  HStack,
  Input,
  Separator,
  Stack,
  Text,
} from '@chakra-ui/react';
import {
  INVENTORY_CONSTANTS,
  WEAPON_DEFINITIONS,
  computeDamageReduction,
  countLootableItems,
  getGameModeDefinition,
  type ArenaItemSnapshot,
  type ChatMessagePayload,
  type GameType,
  type MatchPhase,
  type PlayerSnapshot,
  type ResourceNodeSnapshot,
  type WavePhase,
} from '@average.dev/barrowfolk-shared';
import {
  DEFAULT_CAMERA_PERSPECTIVE,
  type CameraPerspective,
} from '../../components/arena/camera/perspectiveConfig';
import {
  BADGE_STYLES,
  DANGER_BUTTON_STYLES,
  INPUT_STYLES,
  PRIMARY_BUTTON_STYLES,
  SECONDARY_BUTTON_STYLES,
  SUCCESS_BUTTON_STYLES,
  UI_BORDER,
  UI_SURFACE,
  UI_TEXT,
} from '../../theme/uiTokens';
import { PerspectiveSwitcher } from './PerspectiveSwitcher';

function formatMessageTime(timestamp: number): string {
  if (!timestamp) return '';
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatTimerSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export interface GameHudOverlayProps {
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
  players: PlayerSnapshot[];
  localPlayer: PlayerSnapshot | null;
  nearbyPickup: ArenaItemSnapshot | null;
  nearbyLootablePlayer: PlayerSnapshot | null;
  nearbyResourceNode: ResourceNodeSnapshot | null;
  messages: ChatMessagePayload[];
  localSessionId: string;
  isHost: boolean;
  bowWarning?: string | null;
  isInventoryOpen: boolean;
  isBuilderOpen: boolean;
  isLootOpen: boolean;
  placedStructureCount: number;
  perspective?: CameraPerspective;
  onSelectPerspective?: (perspective: CameraPerspective) => void;
  onToggleInventory: () => void;
  onToggleBuilder: () => void;
  onOpenLoot: (sessionId: string) => void;
  onPickupItem: (itemId: string) => void;
  onHarvestResource: (nodeId: string) => void;
  onHarvestHoldStart?: (nodeId: string) => void;
  onHarvestHoldStop?: () => void;
  onStartWaveEarly: () => void;
  onSendChat: (text: string) => void;
  onResetMatch: () => void;
  onLeave: () => void;
}

export function GameHudOverlay({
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
  players,
  localPlayer,
  nearbyPickup,
  nearbyLootablePlayer,
  nearbyResourceNode,
  messages,
  localSessionId,
  isHost,
  bowWarning = null,
  isInventoryOpen,
  isBuilderOpen,
  isLootOpen,
  placedStructureCount,
  perspective = DEFAULT_CAMERA_PERSPECTIVE,
  onSelectPerspective,
  onToggleInventory,
  onToggleBuilder,
  onOpenLoot,
  onPickupItem,
  onHarvestResource,
  onHarvestHoldStart,
  onHarvestHoldStop,
  onStartWaveEarly,
  onSendChat,
  onResetMatch,
  onLeave,
}: GameHudOverlayProps) {
  const [chatDraft, setChatDraft] = useState('');
  const [isChatOpen, setIsChatOpen] = useState(true);
  const [showFightBanner, setShowFightBanner] = useState(false);
  const prevPhaseRef = useRef<MatchPhase>(phase);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (prevPhaseRef.current === 'countdown' && phase === 'playing') {
      setShowFightBanner(true);
      const timer = window.setTimeout(() => setShowFightBanner(false), 900);
      prevPhaseRef.current = phase;
      return () => window.clearTimeout(timer);
    }
    prevPhaseRef.current = phase;
    return undefined;
  }, [phase]);

  useEffect(() => {
    if (!isChatOpen) return;
    chatEndRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages.length, isChatOpen]);

  const handleChatSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const trimmed = chatDraft.trim();
    if (!trimmed) return;
    onSendChat(trimmed);
    setChatDraft('');
  };

  const isZombieDefense = gameType === 'zombie_defense';
  const isPlayground = gameType === 'playground';
  const modeDef = getGameModeDefinition(gameType);
  const canBuild = modeDef.builderMode !== 'disabled';
  const isSurvivalMap = modeDef.mapVariant === 'survival';
  const usesWaves = modeDef.usesWaves;
  const winner = winnerSessionId
    ? players.find((p) => p.sessionId === winnerSessionId)
    : undefined;
  const armorPct = localPlayer
    ? Math.round(computeDamageReduction(localPlayer.equipment) * 100)
    : 0;
  const hpPct =
    localPlayer && localPlayer.maxHealth > 0
      ? Math.max(0, Math.min(100, (localPlayer.health / localPlayer.maxHealth) * 100))
      : 0;

  return (
    <Box
      position="absolute"
      inset={0}
      pointerEvents="none"
      zIndex={10}
      p={{ base: 3, md: 4 }}
      pl={{ base: 3, md: isLootOpen ? '388px' : 4 }}
      pr={{ base: 3, md: isInventoryOpen || isBuilderOpen ? '388px' : 4 }}
      display="flex"
      flexDirection="column"
      justifyContent="space-between"
      transition="padding 160ms ease"
    >
      {/* Top HUD Bar */}
      <Flex align="flex-start" justify="space-between" gap={3} flexWrap="wrap">
        <Box
          pointerEvents="auto"
          px={4}
          py={3}
          borderRadius="xl"
          border="1px solid"
          borderColor={UI_BORDER.subtle}
          bg={UI_SURFACE.panel}
          boxShadow="0 8px 24px rgba(74, 54, 32, 0.2)"
          maxW="md"
        >
          <Stack gap={2}>
            <HStack gap={2.5} flexWrap="wrap">
              <Heading
                as="h1"
                size="md"
                fontFamily="var(--font-display)"
                letterSpacing="0.06em"
                color={UI_TEXT.heading}
              >
                {lobbyName}
              </Heading>
              <Badge
                borderWidth="1px"
                borderRadius="full"
                px={2.5}
                {...(isZombieDefense
                  ? BADGE_STYLES.purple
                  : isPlayground
                    ? BADGE_STYLES.green
                    : BADGE_STYLES.blue)}
              >
                {modeDef.label}
              </Badge>
              <Badge
                borderWidth="1px"
                borderRadius="full"
                px={2.5}
                {...(phase === 'playing'
                  ? BADGE_STYLES.green
                  : phase === 'countdown'
                    ? BADGE_STYLES.amber
                    : BADGE_STYLES.purple)}
              >
                {phase === 'playing'
                  ? 'In Match'
                  : phase === 'countdown'
                    ? 'Starting…'
                    : 'Match Ended'}
              </Badge>
            </HStack>

            <HStack gap={3} flexWrap="wrap">
              <Badge {...BADGE_STYLES.neutral} borderWidth="1px" fontFamily="monospace" size="sm">
                ID: {roomId}
              </Badge>
              <Text fontSize="xs" fontWeight="700" color={UI_TEXT.primary}>
                {players.length} / {maxPlayers} Players
              </Text>
            </HStack>

            <HStack gap={1.5} flexWrap="wrap">
              {players.map((player) => {
                const isYou = player.sessionId === localSessionId;
                const badgeStyle = !player.isAlive
                  ? BADGE_STYLES.red
                  : player.isHost
                    ? BADGE_STYLES.amber
                    : isYou
                      ? BADGE_STYLES.blue
                      : BADGE_STYLES.neutral;
                return (
                  <Badge key={player.sessionId} size="sm" borderWidth="1px" {...badgeStyle}>
                    {player.name}
                    {player.isHost ? ' (Host)' : ''}
                    {!player.isAlive ? ' ✕' : ''}
                  </Badge>
                );
              })}
            </HStack>
          </Stack>
        </Box>

        {usesWaves && phase === 'playing' && (
          <Box
            pointerEvents="auto"
            px={5}
            py={2.5}
            borderRadius="xl"
            border="1px solid"
            borderColor={wavePhase === 'combat' ? UI_BORDER.danger : UI_BORDER.accent}
            bg={UI_SURFACE.panel}
            boxShadow="0 8px 24px rgba(74, 54, 32, 0.22)"
            data-testid="wave-hud-banner"
          >
            <HStack gap={4} flexWrap="wrap" justify="center">
              <Stack gap={0} align="center">
                <Text
                  fontSize="2xs"
                  fontWeight="700"
                  letterSpacing="0.1em"
                  textTransform="uppercase"
                  color={UI_TEXT.accent}
                >
                  Day {Math.max(1, waveNumber)}
                </Text>
                <Text fontSize="md" fontWeight="800" color={UI_TEXT.heading}>
                  {wavePhase === 'prep'
                    ? `Prep · ${formatTimerSeconds(waveTimerSeconds)}`
                    : `Wave Active · ${zombiesRemaining} Left`}
                </Text>
              </Stack>
              {isHost && wavePhase === 'prep' && (
                <Button
                  size="xs"
                  data-testid="start-wave-early-btn"
                  {...PRIMARY_BUTTON_STYLES}
                  onClick={onStartWaveEarly}
                >
                  Start Wave Early
                </Button>
              )}
            </HStack>
          </Box>
        )}

        <HStack pointerEvents="auto" gap={2} flexWrap="wrap">
          {onSelectPerspective && (
            <PerspectiveSwitcher
              perspective={perspective}
              onSelectPerspective={onSelectPerspective}
            />
          )}
          {canBuild && phase === 'playing' && (
            <Button
              size="sm"
              data-testid="toggle-builder-btn"
              {...(isBuilderOpen ? PRIMARY_BUTTON_STYLES : SECONDARY_BUTTON_STYLES)}
              boxShadow="0 4px 14px rgba(74, 54, 32, 0.18)"
              onClick={onToggleBuilder}
            >
              Builder ({placedStructureCount}) [B]
            </Button>
          )}
          <Button
            size="sm"
            {...(isInventoryOpen ? PRIMARY_BUTTON_STYLES : SECONDARY_BUTTON_STYLES)}
            boxShadow="0 4px 14px rgba(74, 54, 32, 0.18)"
            onClick={onToggleInventory}
          >
            Inventory ({localPlayer?.inventory.length ?? 0}) [I]
          </Button>
          {isHost && phase === 'ended' && (
            <Button size="sm" {...SUCCESS_BUTTON_STYLES} onClick={onResetMatch}>
              Play Again
            </Button>
          )}
          <Button
            size="sm"
            {...DANGER_BUTTON_STYLES}
            boxShadow="0 4px 14px rgba(74, 54, 32, 0.18)"
            onClick={onLeave}
          >
            Leave Match
          </Button>
        </HStack>
      </Flex>

      {/* Center Countdown / Fight Transition Banner */}
      {phase === 'countdown' && (
        <Flex justify="center" pointerEvents="none">
          <Box
            px={10}
            py={6}
            borderRadius="2xl"
            border="2px solid"
            borderColor={UI_BORDER.accent}
            bg={UI_SURFACE.panel}
            boxShadow="0 16px 44px rgba(74, 54, 32, 0.28)"
            textAlign="center"
            data-testid="match-countdown"
          >
            <Stack gap={1} align="center">
              <Text
                fontSize="xs"
                fontWeight="700"
                letterSpacing="0.16em"
                textTransform="uppercase"
                color={UI_TEXT.accent}
              >
                Get Ready
              </Text>
              <Heading
                as="h2"
                fontFamily="var(--font-display)"
                fontSize="6xl"
                lineHeight="1"
                color={UI_TEXT.heading}
              >
                {countdownSeconds > 0 ? countdownSeconds : 'GO!'}
              </Heading>
              <Text fontSize="xs" color={UI_TEXT.secondary} mt={1}>
                Adjust camera angle or zoom before the fight begins
              </Text>
            </Stack>
          </Box>
        </Flex>
      )}

      {showFightBanner && phase === 'playing' && (
        <Flex justify="center" pointerEvents="none">
          <Box
            px={10}
            py={4}
            borderRadius="2xl"
            border="2px solid"
            borderColor={UI_BORDER.accent}
            bg="#2f5d3a"
            boxShadow="0 16px 44px rgba(74, 54, 32, 0.32)"
          >
            <Heading
              as="h2"
              fontFamily="var(--font-display)"
              fontSize="4xl"
              letterSpacing="0.14em"
              color="#fffaf0"
            >
              FIGHT!
            </Heading>
          </Box>
        </Flex>
      )}

      {/* Transient Bow/Quiver warning */}
      {bowWarning && phase === 'playing' && (
        <Flex justify="center" pointerEvents="none">
          <Box
            px={4}
            py={2}
            borderRadius="full"
            border="1px solid"
            borderColor={UI_BORDER.danger}
            bg="rgba(155, 44, 44, 0.92)"
            color="#fffaf0"
            fontSize="xs"
            fontWeight="700"
            boxShadow="0 8px 24px rgba(74, 54, 32, 0.28)"
            data-testid="bow-quiver-warning"
          >
            {bowWarning}
          </Box>
        </Flex>
      )}

      {/* Center Status Banner (Winner / Eliminated) */}
      {(phase === 'ended' || (localPlayer && !localPlayer.isAlive)) && (
        <Flex justify="center" pointerEvents="none">
          <Box
            pointerEvents="auto"
            px={6}
            py={4}
            borderRadius="2xl"
            border="1px solid"
            borderColor={phase === 'ended' ? UI_BORDER.accent : UI_BORDER.danger}
            bg={UI_SURFACE.panel}
            boxShadow="0 14px 34px rgba(74, 54, 32, 0.24)"
            textAlign="center"
          >
            {phase === 'ended' ? (
              <Stack gap={2} align="center">
                <Heading as="h2" size="lg" fontFamily="var(--font-display)" color={UI_TEXT.heading}>
                  {isZombieDefense
                    ? `Defeated on Day ${Math.max(1, waveNumber)}`
                    : winner
                      ? `${winner.name} Wins!`
                      : 'Match Over'}
                </Heading>
                <Text fontSize="xs" color={UI_TEXT.secondary}>
                  {isHost
                    ? 'Click Play Again to return to the waiting lobby.'
                    : 'Waiting for the host to start another round.'}
                </Text>
                {isHost && (
                  <Button size="sm" {...PRIMARY_BUTTON_STYLES} onClick={onResetMatch}>
                    Play Again
                  </Button>
                )}
              </Stack>
            ) : (
              <Text fontSize="sm" fontWeight="700" color={UI_TEXT.danger}>
                Eliminated — Spectating the remaining fighters
              </Text>
            )}
          </Box>
        </Flex>
      )}

      {/* Bottom-Center Pickup / Corpse Loot / Harvest Prompt */}
      {localPlayer?.isAlive &&
        (phase === 'playing' || phase === 'ended') &&
        ((phase === 'playing' && (nearbyPickup || nearbyResourceNode)) ||
          (nearbyLootablePlayer && !isLootOpen)) && (
          <Flex justify="center" gap={2} flexWrap="wrap" pointerEvents="none" mb={2}>
            {phase === 'playing' && nearbyResourceNode && (() => {
              const isWood = nearbyResourceNode.resourceType === 'wood';
              const isActiveHarvest =
                localPlayer.action === (isWood ? 'chop' : 'mine');
              const actionKeyHint =
                perspective === 'ots'
                  ? '[LMB / E]'
                  : perspective === 'arpg'
                    ? '[Click / E]'
                    : '[E]';
              const promptLabel = isActiveHarvest
                ? `${isWood ? 'Chopping' : 'Mining'} ${nearbyResourceNode.label} (${nearbyResourceNode.remaining}/${nearbyResourceNode.maxAmount})...`
                : `${actionKeyHint} Hold to ${isWood ? 'Chop' : 'Mine'} ${nearbyResourceNode.label} (${nearbyResourceNode.remaining}/${nearbyResourceNode.maxAmount})`;

              return (
                <Button
                  pointerEvents="auto"
                  size="sm"
                  data-testid="harvest-prompt"
                  {...SUCCESS_BUTTON_STYLES}
                  boxShadow="0 8px 24px rgba(74, 54, 32, 0.22)"
                  onPointerDown={() => {
                    if (onHarvestHoldStart) {
                      onHarvestHoldStart(nearbyResourceNode.id);
                    } else {
                      onHarvestResource(nearbyResourceNode.id);
                    }
                  }}
                  onPointerUp={() => onHarvestHoldStop?.()}
                  onPointerLeave={() => onHarvestHoldStop?.()}
                  onPointerCancel={() => onHarvestHoldStop?.()}
                  onKeyDown={(e) => {
                    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
                      onHarvestHoldStart?.(nearbyResourceNode.id);
                    }
                  }}
                  onKeyUp={(e) => {
                    if (e.key === ' ' || e.key === 'Enter') {
                      onHarvestHoldStop?.();
                    }
                  }}
                >
                  {promptLabel}
                </Button>
              );
            })()}
            {nearbyLootablePlayer && !isLootOpen && (
              <Button
                pointerEvents="auto"
                size="sm"
                data-testid="loot-prompt"
                {...(countLootableItems(nearbyLootablePlayer) > 0
                  ? PRIMARY_BUTTON_STYLES
                  : SECONDARY_BUTTON_STYLES)}
                boxShadow="0 8px 24px rgba(74, 54, 32, 0.22)"
                onClick={() => onOpenLoot(nearbyLootablePlayer.sessionId)}
              >
                {countLootableItems(nearbyLootablePlayer) > 0
                  ? `[E] Loot ${nearbyLootablePlayer.name} (${countLootableItems(nearbyLootablePlayer)})`
                  : `[E] Inspect ${nearbyLootablePlayer.name} (Empty)`}
              </Button>
            )}
            {phase === 'playing' && nearbyPickup && (
              <Button
                pointerEvents="auto"
                size="sm"
                data-testid="pickup-prompt"
                {...(localPlayer.inventory.length >= INVENTORY_CONSTANTS.MAX_SLOTS
                  ? SECONDARY_BUTTON_STYLES
                  : PRIMARY_BUTTON_STYLES)}
                disabled={localPlayer.inventory.length >= INVENTORY_CONSTANTS.MAX_SLOTS}
                boxShadow="0 8px 24px rgba(74, 54, 32, 0.22)"
                onClick={() => onPickupItem(nearbyPickup.id)}
              >
                {localPlayer.inventory.length >= INVENTORY_CONSTANTS.MAX_SLOTS
                  ? `Backpack Full (${localPlayer.inventory.length}/${INVENTORY_CONSTANTS.MAX_SLOTS}) — Drop an item for ${nearbyPickup.label}`
                  : `[E] Pick up ${nearbyPickup.label}`}
              </Button>
            )}
          </Flex>
        )}

      {/* Bottom HUD Row */}
      <Flex align="flex-end" justify="space-between" gap={3} flexWrap="wrap">
        {/* Bottom-Left: Collapsible Chat */}
        <Box
          pointerEvents="auto"
          w={{ base: 'full', sm: '310px' }}
          borderRadius="xl"
          border="1px solid"
          borderColor={UI_BORDER.subtle}
          bg={UI_SURFACE.panel}
          boxShadow="0 8px 24px rgba(74, 54, 32, 0.2)"
          p={3}
        >
          <Flex align="center" justify="space-between" mb={isChatOpen ? 2 : 0}>
            <Text
              fontSize="xs"
              fontWeight="700"
              letterSpacing="0.06em"
              textTransform="uppercase"
              color={UI_TEXT.accent}
            >
              Chat
            </Text>
            <Button
              size="xs"
              variant="ghost"
              color={UI_TEXT.secondary}
              _hover={{ color: UI_TEXT.primary, bg: 'rgba(92, 68, 42, 0.12)' }}
              onClick={() => setIsChatOpen((prev) => !prev)}
            >
              {isChatOpen ? 'Hide' : `Show (${messages.length})`}
            </Button>
          </Flex>

          {isChatOpen && (
            <Stack gap={2}>
              <Separator borderColor={UI_BORDER.subtle} />
              <Stack maxH="140px" overflowY="auto" gap={1.5} pr={1}>
                {messages.length === 0 ? (
                  <Text fontSize="xs" color={UI_TEXT.secondary} fontStyle="italic">
                    No messages yet.
                  </Text>
                ) : (
                  messages.map((msg) => {
                    const isSystem = msg.senderSessionId === 'system';
                    if (isSystem) {
                      return (
                        <Text key={msg.id} fontSize="xs" fontStyle="italic" color={UI_TEXT.accent}>
                          {msg.text}
                        </Text>
                      );
                    }
                    return (
                      <Box key={msg.id} fontSize="xs" color={UI_TEXT.primary}>
                        <Text as="span" fontWeight="700" color={UI_TEXT.accent}>
                          {msg.senderName}
                        </Text>{' '}
                        <Text as="span" color={UI_TEXT.muted} fontSize="2xs">
                          {formatMessageTime(msg.timestamp)}
                        </Text>
                        <Text wordBreak="break-word">{msg.text}</Text>
                      </Box>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </Stack>

              <chakra.form display="flex" gap={2} onSubmit={handleChatSubmit}>
                <Input
                  size="sm"
                  aria-label="Chat message"
                  placeholder="Type a message..."
                  value={chatDraft}
                  maxLength={280}
                  onChange={(event) => setChatDraft(event.target.value)}
                  {...INPUT_STYLES}
                />
                <Button size="sm" type="submit" {...PRIMARY_BUTTON_STYLES} disabled={!chatDraft.trim()}>
                  Send
                </Button>
              </chakra.form>
            </Stack>
          )}
        </Box>

        {/* Bottom-Center: Local Fighter Status */}
        {localPlayer && (
          <Box
            pointerEvents="auto"
            px={4}
            py={2.5}
            borderRadius="xl"
            border="1px solid"
            borderColor={UI_BORDER.subtle}
            bg={UI_SURFACE.panel}
            boxShadow="0 8px 24px rgba(74, 54, 32, 0.2)"
            minW="250px"
          >
            <Stack gap={1.5}>
              <HStack justify="space-between" fontSize="xs" gap={2}>
                <Text fontWeight="700" color={UI_TEXT.primary}>
                  HP {localPlayer.health} / {localPlayer.maxHealth}
                </Text>
                <HStack gap={1.5}>
                  <Badge size="sm" borderWidth="1px" {...BADGE_STYLES.amber}>
                    {WEAPON_DEFINITIONS[localPlayer.weapon].label}
                  </Badge>
                  {localPlayer.weapon === 'bow' && !localPlayer.equipment.quiver && (
                    <Badge
                      size="sm"
                      borderWidth="1px"
                      {...BADGE_STYLES.red}
                      data-testid="no-quiver-badge"
                    >
                      No Quiver
                    </Badge>
                  )}
                  <Badge size="sm" borderWidth="1px" {...BADGE_STYLES.cyan}>
                    {armorPct}% Armor
                  </Badge>
                  <Badge size="sm" borderWidth="1px" {...BADGE_STYLES.neutral}>
                    {localPlayer.kills} KO
                  </Badge>
                </HStack>
              </HStack>
              {isSurvivalMap && (
                <HStack gap={2} fontSize="xs" data-testid="player-resources-bar">
                  <Badge size="sm" borderWidth="1px" {...BADGE_STYLES.green}>
                    Wood: {localPlayer.resources.wood}
                  </Badge>
                  <Badge size="sm" borderWidth="1px" {...BADGE_STYLES.neutral}>
                    Stone: {localPlayer.resources.stone}
                  </Badge>
                </HStack>
              )}
              <Box w="full" h="8px" borderRadius="full" bg="rgba(92, 68, 42, 0.2)" overflow="hidden">
                <Box
                  h="full"
                  w={`${hpPct}%`}
                  bg={hpPct > 50 ? '#2f5d3a' : hpPct > 25 ? '#b45309' : '#9b2c2c'}
                  transition="width 140ms ease"
                />
              </Box>
            </Stack>
          </Box>
        )}

        {/* Bottom-Right: Perspective-aware Controls Hint */}
        <Box
          pointerEvents="auto"
          px={3.5}
          py={2}
          borderRadius="xl"
          border="1px solid"
          borderColor={UI_BORDER.subtle}
          bg={UI_SURFACE.panel}
          boxShadow="0 8px 24px rgba(74, 54, 32, 0.2)"
          display={{ base: 'none', lg: 'block' }}
          data-testid="controls-hint-bar"
        >
          <HStack gap={2.5} fontSize="xs" color={UI_TEXT.primary} flexWrap="wrap">
            {perspective === 'arpg' ? (
              <>
                <Text>
                  <Text as="span" fontFamily="monospace" fontWeight="700" color={UI_TEXT.accent}>
                    LMB / WASD
                  </Text>{' '}
                  Move
                </Text>
                <Text color={UI_TEXT.muted}>|</Text>
                <Text>
                  <Text as="span" fontFamily="monospace" fontWeight="700" color={UI_TEXT.accent}>
                    RMB / Shift+LMB
                  </Text>{' '}
                  Attack
                </Text>
                <Text color={UI_TEXT.muted}>|</Text>
                <Text>
                  <Text as="span" fontFamily="monospace" fontWeight="700" color={UI_TEXT.accent}>
                    Scroll
                  </Text>{' '}
                  Zoom
                </Text>
              </>
            ) : perspective === 'ots' ? (
              <>
                <Text>
                  <Text as="span" fontFamily="monospace" fontWeight="700" color={UI_TEXT.accent}>
                    WASD
                  </Text>{' '}
                  Move
                </Text>
                <Text color={UI_TEXT.muted}>|</Text>
                <Text>
                  <Text as="span" fontFamily="monospace" fontWeight="700" color={UI_TEXT.accent}>
                    Mouse Look
                  </Text>{' '}
                  Aim
                </Text>
                <Text color={UI_TEXT.muted}>|</Text>
                <Text>
                  <Text as="span" fontFamily="monospace" fontWeight="700" color={UI_TEXT.accent}>
                    LMB / RMB
                  </Text>{' '}
                  Attack / ADS
                </Text>
                <Text color={UI_TEXT.muted}>|</Text>
                <Text>
                  <Text as="span" fontFamily="monospace" fontWeight="700" color={UI_TEXT.accent}>
                    Q
                  </Text>{' '}
                  Shoulder
                </Text>
              </>
            ) : (
              <>
                <Text>
                  <Text as="span" fontFamily="monospace" fontWeight="700" color={UI_TEXT.accent}>
                    WASD
                  </Text>{' '}
                  Move
                </Text>
                <Text color={UI_TEXT.muted}>|</Text>
                <Text>
                  <Text as="span" fontFamily="monospace" fontWeight="700" color={UI_TEXT.accent}>
                    Mid-Drag / ←→
                  </Text>{' '}
                  Rotate
                </Text>
                <Text color={UI_TEXT.muted}>|</Text>
                <Text>
                  <Text as="span" fontFamily="monospace" fontWeight="700" color={UI_TEXT.accent}>
                    Scroll / ↑↓
                  </Text>{' '}
                  Zoom
                </Text>
                <Text color={UI_TEXT.muted}>|</Text>
                <Text>
                  <Text as="span" fontFamily="monospace" fontWeight="700" color={UI_TEXT.accent}>
                    Mouse / F
                  </Text>{' '}
                  Aim &amp; Attack
                </Text>
              </>
            )}
            <Text color={UI_TEXT.muted}>|</Text>
            <Text>
              <Text as="span" fontFamily="monospace" fontWeight="700" color={UI_TEXT.accent}>
                E
              </Text>{' '}
              Interact
            </Text>
            <Text color={UI_TEXT.muted}>|</Text>
            <Text>
              <Text as="span" fontFamily="monospace" fontWeight="700" color={UI_TEXT.accent}>
                V
              </Text>{' '}
              Camera
            </Text>
            <Text color={UI_TEXT.muted}>|</Text>
            <Text>
              <Text as="span" fontFamily="monospace" fontWeight="700" color={UI_TEXT.accent}>
                I / Tab
              </Text>{' '}
              Inventory
            </Text>
            {canBuild && (
              <>
                <Text color={UI_TEXT.muted}>|</Text>
                <Text>
                  <Text as="span" fontFamily="monospace" fontWeight="700" color={UI_TEXT.accent}>
                    B
                  </Text>{' '}
                  Builder
                </Text>
              </>
            )}
          </HStack>
        </Box>
      </Flex>
    </Box>
  );
}
