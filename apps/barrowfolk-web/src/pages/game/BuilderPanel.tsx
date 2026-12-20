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
  getBuildableDefinition,
  type BuildableCategory,
  type BuildableDefinition,
  type PlacedStructureSnapshot,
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
    case 'stone_pillar':
      return (
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M7 5h10M8 5v14M16 5v14M6 19h12M10.5 8v8M13.5 8v8" />
        </svg>
      );
    case 'oak_barrel':
      return (
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <ellipse cx="12" cy="5.5" rx="5.5" ry="2" />
          <path d="M6.5 5.5c-1.3 4-1.3 9 0 13 0 1.1 2.5 2 5.5 2s5.5-.9 5.5-2c1.3-4 1.3-9 0-13" />
          <path d="M6 10h12M6 14.5h12" />
        </svg>
      );
    case 'timber_bench':
      return (
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 11h16v2.5H4z" />
          <path d="M6.5 13.5V19M17.5 13.5V19M6.5 16h11" />
        </svg>
      );
    case 'wooden_crate':
    default:
      return (
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="4.5" y="4.5" width="15" height="15" rx="1.5" />
          <path d="M4.5 9.5h15M4.5 14.5h15M5 5l14 14" strokeOpacity="0.65" />
        </svg>
      );
  }
}

export interface BuilderPanelProps {
  structures: PlacedStructureSnapshot[];
  armedBuildableId: string | null;
  selectedStructure: PlacedStructureSnapshot | null;
  movingStructureId: string | null;
  gridSize: number | null;
  chainSnapEnabled: boolean;
  manualRotationY: number;
  wireframeAll: boolean;
  onSelectBuildable: (buildableId: string | null) => void;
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
  structures,
  armedBuildableId,
  selectedStructure,
  movingStructureId,
  gridSize,
  chainSnapEnabled,
  manualRotationY,
  wireframeAll,
  onSelectBuildable,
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
                <Badge size="xs" borderWidth="1px" {...BADGE_STYLES.amber}>
                  Dev Mode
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

          {/* Active Mode Status Banner */}
          <Box
            p={2.5}
            borderRadius="xl"
            border="1px solid"
            borderColor={
              armedDef || isMoving ? UI_BORDER.accent : UI_BORDER.subtle
            }
            bg={UI_SURFACE.cardMuted}
          >
            <HStack justify="space-between" gap={2}>
              <Text fontSize="xs" fontWeight="700" color={UI_TEXT.primary}>
                {isMoving && selectedDef
                  ? `Moving: ${selectedDef.label}`
                  : armedDef
                    ? `Placing: ${armedDef.label}`
                    : selectedDef
                      ? `Selected: ${selectedDef.label}`
                      : 'Select Mode (Click placed objects)'}
              </Text>
              {(armedDef || isMoving) && (
                <Button
                  size="2xs"
                  {...SECONDARY_BUTTON_STYLES}
                  onClick={() => onSelectBuildable(null)}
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
          {(['structure', 'prop'] as const).map((category) => (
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
                  return (
                    <chakra.button
                      key={def.id}
                      type="button"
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
                      cursor="pointer"
                      _hover={{ borderColor: '#2f5d3a', bg: '#efe0be' }}
                      transition="border-color 120ms ease, background 120ms ease"
                      data-testid={`buildable-item-${def.id}`}
                      onClick={() => onSelectBuildable(isArmed ? null : def.id)}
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
                        {...(def.snapping.defaultMode === 'chain'
                          ? BADGE_STYLES.cyan
                          : BADGE_STYLES.neutral)}
                      >
                        {def.snapping.defaultMode === 'chain'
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
          ))}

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
            <Button
              size="xs"
              {...DANGER_BUTTON_STYLES}
              disabled={structures.length === 0}
              onClick={onClearAll}
            >
              Clear All
            </Button>
          </HStack>
        </Stack>
      </Box>

      <ItemTooltip info={tooltip} />
    </>
  );
}
