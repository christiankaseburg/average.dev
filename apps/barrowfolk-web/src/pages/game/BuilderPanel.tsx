import { useState, type MouseEvent } from 'react';
import {
  Badge,
  Box,
  Button,
  chakra,
  Flex,
  Grid,
  Heading,
  HStack,
  Separator,
  Stack,
  Text,
} from '@chakra-ui/react';
import {
  BUILDABLE_DEFINITIONS,
  BUILDER_CONSTANTS,
  DEFAULT_GAME_TYPE,
  NPC_DEFINITIONS,
  canAffordBuildable,
  createEmptyResources,
  getBuildableDefinition,
  getGameModeDefinition,
  type BuildableCategory,
  type BuildableDefinition,
  type EquipmentSlot,
  type GameType,
  type NpcType,
  type PlacedStructureSnapshot,
  type PlayerResources,
  type PlaygroundQuickAction,
  type WeaponType,
} from '@average.dev/barrowfolk-shared';

import {
  BADGE_STYLES,
  DANGER_BUTTON_STYLES,
  PRIMARY_BUTTON_STYLES,
  SECONDARY_BUTTON_STYLES,
  UI_BORDER,
  UI_SURFACE,
  UI_TEXT,
} from '../../theme/uiTokens';
import { ItemTooltip, type TooltipItemInfo } from './inventory/ItemTooltip';

export type PlaygroundSpawnTarget =
  | { kind: 'npc'; npcType: NpcType; label: string }
  | { kind: 'weapon'; weapon: WeaponType; label: string }
  | { kind: 'armor'; slot: EquipmentSlot; label: string };

const PLAYGROUND_ITEM_TARGETS: ReadonlyArray<{
  key: string;
  target: Exclude<PlaygroundSpawnTarget, { kind: 'npc' }>;
  badge: string;
}> = [
  { key: 'sword', target: { kind: 'weapon', weapon: 'sword', label: 'Sword' }, badge: 'Weapon' },
  { key: 'bow', target: { kind: 'weapon', weapon: 'bow', label: 'Bow' }, badge: 'Weapon' },
  { key: 'hatchet', target: { kind: 'weapon', weapon: 'hatchet', label: 'Hatchet' }, badge: 'Tool' },
  { key: 'pickaxe', target: { kind: 'weapon', weapon: 'pickaxe', label: 'Pickaxe' }, badge: 'Tool' },
  { key: 'quiver', target: { kind: 'armor', slot: 'quiver', label: 'Quiver' }, badge: 'Gear' },
  { key: 'bodyArmor', target: { kind: 'armor', slot: 'bodyArmor', label: 'Body Armor' }, badge: 'Armor' },
  { key: 'legArmor', target: { kind: 'armor', slot: 'legArmor', label: 'Leg Armor' }, badge: 'Armor' },
];

function isSameSpawnTarget(
  a: PlaygroundSpawnTarget | null | undefined,
  b: PlaygroundSpawnTarget
): boolean {
  if (!a || a.kind !== b.kind) return false;
  if (a.kind === 'npc' && b.kind === 'npc') return a.npcType === b.npcType;
  if (a.kind === 'weapon' && b.kind === 'weapon') return a.weapon === b.weapon;
  if (a.kind === 'armor' && b.kind === 'armor') return a.slot === b.slot;
  return false;
}

function formatDegrees(rad: number): string {
  const deg = Math.round((rad * 180) / Math.PI);
  const normalized = ((deg % 360) + 360) % 360;
  return `${normalized}°`;
}

function buildCatalogTooltip(
  def: BuildableDefinition,
  isArmed: boolean,
  anchorY: number
): TooltipItemInfo {
  const snapLabel =
    def.snapping.defaultMode === 'chain'
      ? 'Fence Chain + Grid'
      : def.snapping.defaultMode === 'grid'
        ? 'Ground Grid'
        : 'Free Placement';

  return {
    title: def.label,
    categoryLabel: def.category === 'structure' ? 'Structure' : 'Prop',
    categoryTone: def.category === 'structure' ? 'green' : 'amber',
    description: def.description,
    stats: [
      {
        label: 'Footprint',
        value: `${def.footprint.width}m × ${def.footprint.depth}m`,
      },
      { label: 'Height', value: `${def.footprint.height}m` },
      { label: 'Snapping', value: snapLabel },
      { label: 'Collision', value: def.collision.blocksMovement ? 'Solid' : 'Passable' },
    ],
    actionHint: isArmed
      ? 'Armed — Left-click ground to place · Click again to disarm'
      : 'Click to select and preview in wireframe build mode',
    anchorY,
  };
}

function BuildableIcon({ buildableId, color }: { buildableId: string; color: string }) {
  switch (buildableId) {
    case 'wood_fence':
      return (
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 5v14M12 6v13M19 5v14" />
          <path d="M3.5 9.5h17M3.5 14.5h17" />
        </svg>
      );
    case 'limestone_wall':
      return (
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="6" width="18" height="13" rx="1" />
          <path d="M3 10.5h18M3 15h18M9 6v4.5M15 6v4.5M12 10.5V15M8 15v4M16 15v4" />
        </svg>
      );
    case 'ballista_tower':
    default:
      return (
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M7 20l1.2-9h7.6L17 20M5 20h14" />
          <path d="M6 11h12M6 8c4-2 8-2 12 0M12 4v7" />
        </svg>
      );
  }
}

export interface BuilderPanelProps {
  gameType?: GameType;
  playerResources?: PlayerResources;
  structures: PlacedStructureSnapshot[];
  armedBuildableId: string | null;
  armedSpawnTarget?: PlaygroundSpawnTarget | null;
  npcCount?: number;
  groundItemCount?: number;
  selectedStructure: PlacedStructureSnapshot | null;
  movingStructureId: string | null;
  gridSize: number | null;
  chainSnapEnabled: boolean;
  manualRotationY: number;
  wireframeAll: boolean;
  onSelectBuildable: (buildableId: string | null) => void;
  onSelectSpawnTarget?: (target: PlaygroundSpawnTarget | null) => void;
  onTriggerPlaygroundAction?: (action: PlaygroundQuickAction) => void;
  onSetGridSize: (gridSize: number | null) => void;
  onToggleChainSnap: () => void;
  onToggleWireframeAll: () => void;
  onRotate: (direction: 1 | -1) => void;
  onStartMoveSelected: () => void;
  onDeleteSelected: () => void;
  onClearAll: () => void;
  onClose: () => void;
}

export function BuilderPanel({
  gameType = DEFAULT_GAME_TYPE,
  playerResources = createEmptyResources(),
  structures,
  armedBuildableId,
  armedSpawnTarget = null,
  npcCount = 0,
  groundItemCount = 0,
  selectedStructure,
  movingStructureId,
  gridSize,
  chainSnapEnabled,
  manualRotationY,
  wireframeAll,
  onSelectBuildable,
  onSelectSpawnTarget,
  onTriggerPlaygroundAction,
  onSetGridSize,
  onToggleChainSnap,
  onToggleWireframeAll,
  onRotate,
  onStartMoveSelected,
  onDeleteSelected,
  onClearAll,
  onClose,
}: BuilderPanelProps) {
  const [tooltip, setTooltip] = useState<TooltipItemInfo | null>(null);
  const modeDef = getGameModeDefinition(gameType);
  const isResourceGated = modeDef.builderMode === 'resource_gated';
  const showPlaygroundTools = modeDef.supportsPlaygroundTools;

  const grouped: Record<BuildableCategory, BuildableDefinition[]> = {
    structure: [],
    prop: [],
  };
  for (const def of BUILDABLE_DEFINITIONS) {
    grouped[def.category].push(def);
  }

  const armedDef = armedBuildableId ? getBuildableDefinition(armedBuildableId) : undefined;
  const selectedDef = selectedStructure
    ? getBuildableDefinition(selectedStructure.buildableId)
    : undefined;
  const isMoving = Boolean(movingStructureId && selectedStructure?.id === movingStructureId);

  const getAnchorY = (event: MouseEvent<HTMLElement>): number =>
    event.currentTarget.getBoundingClientRect().top;

  return (
    <>
      <Box
        position="fixed"
        top={{ base: 2, sm: 4 }}
        right={{ base: 2, sm: 4 }}
        bottom={{ base: 2, sm: 4 }}
        w={{ base: 'calc(100vw - 16px)', sm: '356px' }}
        zIndex={40}
        overflowY="auto"
        p={4}
        borderRadius="2xl"
        border="1px solid"
        borderColor={UI_BORDER.strong}
        bg={UI_SURFACE.panelSolid}
        boxShadow="0 18px 42px rgba(74, 54, 32, 0.28)"
        data-testid="builder-drawer"
        onPointerDown={(event) => event.stopPropagation()}
        onPointerUp={(event) => event.stopPropagation()}
        onMouseLeave={() => setTooltip(null)}
      >
        <Stack gap={4}>
          {/* Header */}
          <Flex justify="space-between" align="center" gap={2}>
            <Stack gap={0.5}>
              <HStack gap={2}>
                <Heading
                  as="h2"
                  size="md"
                  fontFamily="var(--font-display)"
                  letterSpacing="0.06em"
                  color={UI_TEXT.heading}
                >
                  Builder
                </Heading>
                <Badge
                  size="xs"
                  borderWidth="1px"
                  {...(isResourceGated ? BADGE_STYLES.green : BADGE_STYLES.amber)}
                >
                  {isResourceGated
                    ? 'Supplies Mode'
                    : showPlaygroundTools
                      ? 'Dev Sandbox'
                      : 'Dev Mode'}
                </Badge>
              </HStack>
              <Text fontSize="2xs" color={UI_TEXT.secondary}>
                Select an object to preview &amp; place · Right-click to disarm
              </Text>
            </Stack>
            <Button size="xs" {...SECONDARY_BUTTON_STYLES} onClick={onClose}>
              Close [B]
            </Button>
          </Flex>

          {isResourceGated && (
            <HStack gap={2} data-testid="builder-resources-summary">
              <Badge size="sm" borderWidth="1px" {...BADGE_STYLES.green}>
                Wood: {playerResources.wood}
              </Badge>
              <Badge size="sm" borderWidth="1px" {...BADGE_STYLES.neutral}>
                Stone: {playerResources.stone}
              </Badge>
            </HStack>
          )}

          {/* Active Mode Status Banner */}
          <Box
            p={2.5}
            borderRadius="xl"
            border="1px solid"
            borderColor={
              armedDef || armedSpawnTarget || isMoving ? UI_BORDER.accent : UI_BORDER.subtle
            }
            bg={UI_SURFACE.cardMuted}
          >
            <HStack justify="space-between" gap={2}>
              <Text fontSize="xs" fontWeight="700" color={UI_TEXT.primary}>
                {isMoving && selectedDef
                  ? `Moving: ${selectedDef.label}`
                  : armedSpawnTarget
                    ? `Spawning: ${armedSpawnTarget.label}`
                    : armedDef
                      ? `Placing: ${armedDef.label}`
                      : selectedDef
                        ? `Selected: ${selectedDef.label}`
                        : 'Select Mode (Click placed objects)'}
              </Text>
              {(armedDef || armedSpawnTarget || isMoving) && (
                <Button
                  size="2xs"
                  {...SECONDARY_BUTTON_STYLES}
                  onClick={() => {
                    onSelectBuildable(null);
                    onSelectSpawnTarget?.(null);
                  }}
                >
                  Disarm
                </Button>
              )}
            </HStack>
          </Box>

          {/* Snapping & View Controls */}
          <Box
            p={3}
            borderRadius="xl"
            border="1px solid"
            borderColor={UI_BORDER.subtle}
            bg={UI_SURFACE.cardMuted}
          >
            <Stack gap={2.5}>
              <HStack justify="space-between">
                <Text
                  fontSize="xs"
                  fontWeight="700"
                  letterSpacing="0.08em"
                  textTransform="uppercase"
                  color={UI_TEXT.accent}
                >
                  Snap &amp; View
                </Text>
                <Badge size="xs" borderWidth="1px" {...BADGE_STYLES.neutral}>
                  Rot {formatDegrees(isMoving || !selectedStructure ? manualRotationY : selectedStructure.rotationY)}
                </Badge>
              </HStack>

              <HStack justify="space-between" gap={2}>
                <Text fontSize="xs" fontWeight="600" color={UI_TEXT.secondary}>
                  Grid [G]
                </Text>
                <HStack gap={1}>
                  {[
                    { label: 'Off', value: null },
                    { label: '1m', value: BUILDER_CONSTANTS.FINE_GRID_SIZE },
                    { label: '2m', value: BUILDER_CONSTANTS.DEFAULT_GRID_SIZE },
                  ].map((option) => {
                    const active = gridSize === option.value;
                    return (
                      <Button
                        key={option.label}
                        size="2xs"
                        {...(active ? PRIMARY_BUTTON_STYLES : SECONDARY_BUTTON_STYLES)}
                        onClick={() => onSetGridSize(option.value)}
                      >
                        {option.label}
                      </Button>
                    );
                  })}
                </HStack>
              </HStack>

              <Grid templateColumns="repeat(2, 1fr)" gap={2}>
                <Button
                  size="xs"
                  {...(chainSnapEnabled ? PRIMARY_BUTTON_STYLES : SECONDARY_BUTTON_STYLES)}
                  onClick={onToggleChainSnap}
                >
                  Fence Snap: {chainSnapEnabled ? 'ON' : 'OFF'}
                </Button>
                <Button
                  size="xs"
                  {...(wireframeAll ? PRIMARY_BUTTON_STYLES : SECONDARY_BUTTON_STYLES)}
                  onClick={onToggleWireframeAll}
                >
                  {wireframeAll ? 'Wireframe: All' : 'Wireframe: Sel'}
                </Button>
              </Grid>

              <Button
                size="xs"
                {...SECONDARY_BUTTON_STYLES}
                onClick={() => onRotate(1)}
              >
                Rotate +45° [R]
              </Button>
            </Stack>
          </Box>

          <Separator borderColor={UI_BORDER.subtle} />

          {/* Buildable Object Catalog */}
          {(['structure', 'prop'] as const).map((category) => {
            if (grouped[category].length === 0) return null;
            return (
            <Stack key={category} gap={2}>
              <HStack justify="space-between">
                <Text
                  fontSize="xs"
                  fontWeight="700"
                  letterSpacing="0.08em"
                  textTransform="uppercase"
                  color={UI_TEXT.accent}
                >
                  {category === 'structure' ? 'Structures' : 'Props'}
                </Text>
                <Badge size="xs" borderWidth="1px" {...BADGE_STYLES.neutral}>
                  {grouped[category].length}
                </Badge>
              </HStack>

              <Grid templateColumns="repeat(3, 1fr)" gap={2}>
                {grouped[category].map((def) => {
                  const isArmed = armedBuildableId === def.id;
                  const affordable = !isResourceGated || canAffordBuildable(def, playerResources);
                  const costLabel = [
                    def.cost?.wood ? `${def.cost.wood}W` : '',
                    def.cost?.stone ? `${def.cost.stone}S` : '',
                  ]
                    .filter(Boolean)
                    .join(' ');
                  return (
                    <chakra.button
                      key={def.id}
                      type="button"
                      disabled={!affordable && !isArmed}
                      opacity={affordable || isArmed ? 1 : 0.55}
                      display="flex"
                      flexDirection="column"
                      alignItems="center"
                      justifyContent="center"
                      gap={1.5}
                      p={2}
                      minH="92px"
                      borderRadius="lg"
                      border={isArmed ? '2px solid' : '1px solid'}
                      borderColor={isArmed ? '#2f5d3a' : UI_BORDER.strong}
                      bg={isArmed ? '#d6ebd9' : UI_SURFACE.slotEquipped}
                      cursor={affordable || isArmed ? 'pointer' : 'not-allowed'}
                      _hover={affordable || isArmed ? { borderColor: '#2f5d3a', bg: '#efe0be' } : undefined}
                      transition="border-color 120ms ease, background 120ms ease"
                      data-testid={`buildable-item-${def.id}`}
                      onClick={() => {
                        if (!affordable && !isArmed) return;
                        onSelectBuildable(isArmed ? null : def.id);
                      }}
                      onMouseEnter={(event) =>
                        setTooltip(buildCatalogTooltip(def, isArmed, getAnchorY(event)))
                      }
                      onMouseLeave={() => setTooltip(null)}
                    >
                      <Flex
                        w="44px"
                        h="44px"
                        borderRadius="md"
                        bg={UI_SURFACE.thumbnailWell}
                        border="1px solid"
                        borderColor="rgba(92, 68, 42, 0.35)"
                        align="center"
                        justify="center"
                      >
                        <BuildableIcon buildableId={def.id} color="#231a11" />
                      </Flex>
                      <Text
                        fontSize="2xs"
                        fontWeight={isArmed ? '700' : '600'}
                        color={UI_TEXT.primary}
                        textAlign="center"
                        lineHeight="1.15"
                        maxW="full"
                        truncate
                      >
                        {def.label}
                      </Text>
                      <Badge
                        size="xs"
                        borderWidth="1px"
                        {...(isResourceGated
                          ? affordable
                            ? BADGE_STYLES.green
                            : BADGE_STYLES.red
                          : def.snapping.defaultMode === 'chain'
                            ? BADGE_STYLES.cyan
                            : BADGE_STYLES.neutral)}
                      >
                        {isResourceGated
                          ? costLabel || 'Free'
                          : def.snapping.defaultMode === 'chain'
                            ? 'Snap'
                            : def.snapping.defaultMode === 'grid'
                              ? 'Grid'
                              : 'Free'}
                      </Badge>
                    </chakra.button>
                  );
                })}
              </Grid>
            </Stack>
            );
          })}

          {/* Playground Spawner & Testing Tools */}
          {showPlaygroundTools && (
            <>
              <Separator borderColor={UI_BORDER.subtle} />
              <Stack gap={2} data-testid="playground-spawner-npcs">
                <HStack justify="space-between">
                  <Text
                    fontSize="xs"
                    fontWeight="700"
                    letterSpacing="0.08em"
                    textTransform="uppercase"
                    color={UI_TEXT.accent}
                  >
                    Spawn NPCs
                  </Text>
                  <Badge size="xs" borderWidth="1px" {...BADGE_STYLES.purple}>
                    {npcCount} active
                  </Badge>
                </HStack>
                <Grid templateColumns="repeat(2, 1fr)" gap={2}>
                  {NPC_DEFINITIONS.map((def) => {
                    const target: PlaygroundSpawnTarget = {
                      kind: 'npc',
                      npcType: def.id,
                      label: def.label,
                    };
                    const isArmed = isSameSpawnTarget(armedSpawnTarget, target);
                    return (
                      <Button
                        key={def.id}
                        size="xs"
                        justifyContent="space-between"
                        data-testid={`spawn-npc-${def.id}`}
                        {...(isArmed ? PRIMARY_BUTTON_STYLES : SECONDARY_BUTTON_STYLES)}
                        onClick={() =>
                          onSelectSpawnTarget?.(isArmed ? null : target)
                        }
                      >
                        <Text as="span" truncate>
                          {def.label}
                        </Text>
                        <Badge
                          size="xs"
                          {...(def.role === 'boss' ? BADGE_STYLES.red : BADGE_STYLES.green)}
                        >
                          {def.role}
                        </Badge>
                      </Button>
                    );
                  })}
                </Grid>
              </Stack>

              <Stack gap={2} data-testid="playground-spawner-items">
                <HStack justify="space-between">
                  <Text
                    fontSize="xs"
                    fontWeight="700"
                    letterSpacing="0.08em"
                    textTransform="uppercase"
                    color={UI_TEXT.accent}
                  >
                    Spawn Gear &amp; Weapons
                  </Text>
                  <Badge size="xs" borderWidth="1px" {...BADGE_STYLES.amber}>
                    {groundItemCount} on map
                  </Badge>
                </HStack>
                <Grid templateColumns="repeat(2, 1fr)" gap={1.5}>
                  {PLAYGROUND_ITEM_TARGETS.map((entry) => {
                    const isArmed = isSameSpawnTarget(
                      armedSpawnTarget,
                      entry.target
                    );
                    return (
                      <Button
                        key={entry.key}
                        size="xs"
                        justifyContent="space-between"
                        data-testid={`spawn-item-${entry.key}`}
                        {...(isArmed ? PRIMARY_BUTTON_STYLES : SECONDARY_BUTTON_STYLES)}
                        onClick={() =>
                          onSelectSpawnTarget?.(isArmed ? null : entry.target)
                        }
                      >
                        <Text as="span" truncate>
                          {entry.target.label}
                        </Text>
                        <Badge size="xs" {...BADGE_STYLES.neutral}>
                          {entry.badge}
                        </Badge>
                      </Button>
                    );
                  })}
                </Grid>
              </Stack>

              <Stack gap={2} data-testid="playground-controls">
                <Text
                  fontSize="xs"
                  fontWeight="700"
                  letterSpacing="0.08em"
                  textTransform="uppercase"
                  color={UI_TEXT.accent}
                >
                  Playground Controls
                </Text>
                <Grid templateColumns="repeat(2, 1fr)" gap={1.5}>
                  <Button
                    size="xs"
                    data-testid="playground-action-replenish_resources"
                    {...SECONDARY_BUTTON_STYLES}
                    onClick={() =>
                      onTriggerPlaygroundAction?.('replenish_resources')
                    }
                  >
                    Replenish Nodes
                  </Button>
                  <Button
                    size="xs"
                    data-testid="playground-action-heal_player"
                    {...SECONDARY_BUTTON_STYLES}
                    onClick={() => onTriggerPlaygroundAction?.('heal_player')}
                  >
                    Heal Self
                  </Button>
                  <Button
                    size="xs"
                    data-testid="playground-action-clear_npcs"
                    {...DANGER_BUTTON_STYLES}
                    disabled={npcCount === 0}
                    onClick={() => onTriggerPlaygroundAction?.('clear_npcs')}
                  >
                    Clear NPCs ({npcCount})
                  </Button>
                  <Button
                    size="xs"
                    data-testid="playground-action-clear_items"
                    {...DANGER_BUTTON_STYLES}
                    disabled={groundItemCount === 0}
                    onClick={() => onTriggerPlaygroundAction?.('clear_items')}
                  >
                    Clear Items ({groundItemCount})
                  </Button>
                </Grid>
              </Stack>
            </>
          )}

          {/* Selected Placed Object Inspector */}
          {selectedStructure && selectedDef && (
            <>
              <Separator borderColor={UI_BORDER.subtle} />
              <Box
                p={3}
                borderRadius="xl"
                border="1px solid"
                borderColor={UI_BORDER.accent}
                bg={UI_SURFACE.card}
                data-testid="selected-structure-inspector"
              >
                <Stack gap={2.5}>
                  <HStack justify="space-between">
                    <Text fontSize="xs" fontWeight="700" color={UI_TEXT.heading}>
                      {selectedDef.label}
                    </Text>
                    <Badge size="xs" borderWidth="1px" {...BADGE_STYLES.amber}>
                      Wireframe Selected
                    </Badge>
                  </HStack>

                  <HStack justify="space-between" fontSize="xs" color={UI_TEXT.secondary}>
                    <Text>
                      Pos: ({selectedStructure.x.toFixed(1)}, {selectedStructure.z.toFixed(1)})
                    </Text>
                    <Text>Rot: {formatDegrees(selectedStructure.rotationY)}</Text>
                  </HStack>
                  {isResourceGated && (
                    <Text fontSize="xs" fontWeight="700" color={UI_TEXT.primary}>
                      HP: {selectedStructure.health} / {selectedStructure.maxHealth}
                    </Text>
                  )}

                  <Grid templateColumns="repeat(3, 1fr)" gap={1.5}>
                    <Button
                      size="xs"
                      {...(isMoving ? PRIMARY_BUTTON_STYLES : SECONDARY_BUTTON_STYLES)}
                      onClick={onStartMoveSelected}
                    >
                      {isMoving ? 'Placing…' : 'Move'}
                    </Button>
                    <Button
                      size="xs"
                      {...SECONDARY_BUTTON_STYLES}
                      onClick={() => onRotate(1)}
                    >
                      Rotate
                    </Button>
                    <Button
                      size="xs"
                      {...DANGER_BUTTON_STYLES}
                      onClick={onDeleteSelected}
                    >
                      Delete
                    </Button>
                  </Grid>
                </Stack>
              </Box>
            </>
          )}

          <Separator borderColor={UI_BORDER.subtle} />

          {/* Placed Count & Dev Clear */}
          <HStack justify="space-between" gap={2}>
            <Text fontSize="xs" fontWeight="600" color={UI_TEXT.secondary}>
              Placed Objects: {structures.length}
            </Text>
            {!isResourceGated && (
              <Button
                size="xs"
                {...DANGER_BUTTON_STYLES}
                disabled={structures.length === 0}
                onClick={onClearAll}
              >
                Clear All
              </Button>
            )}
          </HStack>
        </Stack>
      </Box>

      <ItemTooltip info={tooltip} />
    </>
  );
}
