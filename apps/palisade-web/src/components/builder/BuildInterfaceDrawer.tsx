import {
  Badge,
  Box,
  Flex,
  Grid,
  HStack,
  Image,
  Stack,
  Text,
  chakra,
} from '@chakra-ui/react';
import {
  ChevronLeft,
  ChevronRight,
  Coins,
  Heart,
  Lightbulb,
  RotateCw,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { StructureCategory, StructureDefinition } from '@average.dev/palisade-shared';
import { useThemePreference } from '../../context/ThemeContext';
import { Button } from '../ui';
import { StoneCornerMedallionSvg } from '../ui/icons';

type FilterTabId = 'all' | 'defense' | 'tower' | 'gate' | 'utility';

const FILTER_TABS: readonly { id: FilterTabId; label: string }[] = [
  { id: 'all', label: 'ALL' },
  { id: 'defense', label: 'DEFENSES' },
  { id: 'tower', label: 'TOWERS' },
  { id: 'gate', label: 'GATES' },
  { id: 'utility', label: 'UTILITY' },
];

export interface BuildInterfaceDrawerProps {
  catalog: readonly StructureDefinition[];
  selectedStructureId: string | null;
  rotationDeg: number;
  availableGold?: number | null;
  isOpen: boolean;
  canDeleteSelected?: boolean;
  onSelectStructure: (id: string | null) => void;
  onDeselect: () => void;
  onRotate: () => void;
  onDeleteSelected?: () => void;
  onClose: () => void;
}

function matchesTab(def: StructureDefinition, tab: FilterTabId): boolean {
  if (tab === 'all') {
    return true;
  }
  const cat: StructureCategory | undefined = def.category;
  if (tab === 'defense') {
    return cat === 'defense' || def.id.includes('wall');
  }
  if (tab === 'tower') {
    return cat === 'tower' || def.id.includes('tower');
  }
  if (tab === 'gate') {
    return cat === 'gate' || def.id.includes('gate');
  }
  return cat === 'utility';
}

/**
 * Right-side collapsible Build Interface drawer harmonized with Palisade's
 * carved limestone (light mode) and slate basalt (dark mode) theme tokens.
 */
export function BuildInterfaceDrawer({
  catalog,
  selectedStructureId,
  rotationDeg,
  availableGold = null,
  isOpen,
  canDeleteSelected = false,
  onSelectStructure,
  onDeselect,
  onRotate,
  onDeleteSelected,
  onClose,
}: BuildInterfaceDrawerProps) {
  const { resolvedTheme } = useThemePreference();
  const isDark = resolvedTheme === 'dark';
  const [activeTab, setActiveTab] = useState<FilterTabId>('all');
  const [isCollapsed, setIsCollapsed] = useState(false);

  if (!isOpen) {
    return null;
  }

  const filtered = catalog.filter((def) => matchesTab(def, activeTab));
  const selectedDef =
    catalog.find((def) => def.id === selectedStructureId) ?? null;

  if (isCollapsed) {
    return (
      <chakra.button
        aria-label="Expand Build Interface"
        bg="var(--palisade-panel-bg-strong)"
        borderColor="var(--palisade-panel-border-strong)"
        borderRadius="10px 0 0 10px"
        borderRightWidth="0"
        borderWidth="2.5px"
        boxShadow="var(--palisade-panel-shadow)"
        color="var(--palisade-heading-accent)"
        cursor="pointer"
        p={2}
        pointerEvents="auto"
        position="fixed"
        right={0}
        top="50%"
        transform="translateY(-50%)"
        type="button"
        zIndex={34}
        onClick={() => setIsCollapsed(false)}
      >
        <ChevronLeft aria-hidden="true" size={20} />
      </chakra.button>
    );
  }

  return (
    <Box
      aria-label="Build Interface"
      backdropFilter="blur(10px)"
      bg="var(--palisade-panel-bg)"
      borderColor="var(--palisade-panel-border-strong)"
      borderRadius="16px 0 0 16px"
      borderRightWidth="0"
      borderWidth="3px"
      boxShadow="var(--palisade-panel-shadow), inset 0 0 0 3px var(--palisade-panel-frame-inner), inset 0 2px 0 var(--palisade-panel-highlight)"
      color="var(--palisade-text)"
      data-side="right"
      display="flex"
      flexDirection="column"
      maxH={{ base: 'calc(100dvh - 10.25rem)', md: 'calc(100dvh - 12.75rem)' }}
      pointerEvents="auto"
      position="fixed"
      right={0}
      top={{ base: '9.5rem', md: '12rem' }}
      w={{ base: '300px', md: '360px' }}
      zIndex={34}
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      {/* Ornate corner medallions on the exposed left corners */}
      <Box
        aria-hidden="true"
        left="-7px"
        pointerEvents="none"
        position="absolute"
        top="-7px"
        zIndex={3}
      >
        <StoneCornerMedallionSvg corner="tl" isDark={isDark} variant="laurel" />
      </Box>
      <Box
        aria-hidden="true"
        bottom="-7px"
        left="-7px"
        pointerEvents="none"
        position="absolute"
        zIndex={3}
      >
        <StoneCornerMedallionSvg corner="bl" isDark={isDark} variant="laurel" />
      </Box>

      {/* Collapse handle tab on the inner (left) edge */}
      <chakra.button
        aria-label="Collapse Build Interface"
        bg="var(--palisade-panel-bg-strong)"
        borderColor="var(--palisade-panel-border-strong)"
        borderRadius="8px 0 0 8px"
        borderRightWidth="0"
        borderWidth="2px"
        boxShadow="var(--palisade-panel-shadow)"
        color="var(--palisade-heading-accent)"
        cursor="pointer"
        left="-26px"
        position="absolute"
        px={1}
        py={3}
        top="50%"
        transform="translateY(-50%)"
        type="button"
        onClick={() => setIsCollapsed(true)}
      >
        <ChevronRight aria-hidden="true" size={16} />
      </chakra.button>

      {/* Ornate Header Plaque */}
      <Flex
        align="center"
        borderBottomColor="var(--palisade-panel-border)"
        borderBottomWidth="1.5px"
        justify="space-between"
        px={3.5}
        py={2.5}
      >
        <HStack gap={2}>
          <Text
            color="var(--palisade-heading)"
            fontFamily="heading"
            fontSize="sm"
            fontWeight="800"
            letterSpacing="0.08em"
            textTransform="uppercase"
          >
            Build Interface
          </Text>
          {availableGold !== null && (
            <Badge
              bg="var(--palisade-panel-recessed)"
              borderColor="var(--palisade-gold-border)"
              borderRadius="full"
              borderWidth="1px"
              color="var(--palisade-heading-accent)"
              fontSize="xs"
              fontWeight="800"
              px={2}
              py={0.5}
            >
              <HStack gap={1}>
                <Coins aria-hidden="true" size={12} />
                <span>{availableGold}g</span>
              </HStack>
            </Badge>
          )}
        </HStack>

        <Button
          aria-label="Close Build Interface"
          minH="28px"
          minW="28px"
          px={1.5}
          size="xs"
          type="button"
          variant="stone"
          onClick={onClose}
        >
          <X aria-hidden="true" size={14} />
        </Button>
      </Flex>

      {/* Filter Tabs */}
      <HStack
        bg="var(--palisade-panel-recessed)"
        borderBottomColor="var(--palisade-panel-border)"
        borderBottomWidth="1px"
        gap={1}
        overflowX="auto"
        px={2.5}
        py={1.5}
      >
        {FILTER_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <chakra.button
              key={tab.id}
              aria-pressed={isActive}
              bg={
                isActive
                  ? 'linear-gradient(180deg, var(--palisade-gold-top) 0%, var(--palisade-gold-bottom) 100%)'
                  : 'transparent'
              }
              borderColor={isActive ? 'var(--palisade-gold-border)' : 'transparent'}
              borderRadius="md"
              borderWidth="1px"
              boxShadow={isActive ? 'var(--palisade-gold-glow)' : 'none'}
              color={isActive ? 'var(--palisade-gold-text)' : 'var(--palisade-text-muted)'}
              cursor="pointer"
              fontSize="10px"
              fontWeight="800"
              letterSpacing="0.06em"
              px={2}
              py={1}
              type="button"
              whiteSpace="nowrap"
              onClick={() => setActiveTab(tab.id)}
            >
              [ {tab.label} ]
            </chakra.button>
          );
        })}
      </HStack>

      {/* Scrollable Blueprint Grid */}
      <Box flex="1" minH="140px" overflowY="auto" p={2.5}>
        {filtered.length === 0 ? (
          <Flex align="center" h="110px" justify="center">
            <Text color="var(--palisade-text-muted)" fontSize="xs">
              More structures coming soon.
            </Text>
          </Flex>
        ) : (
          <Grid gap={2} templateColumns="repeat(3, minmax(0, 1fr))">
            {filtered.map((def) => {
              const isSelected = def.id === selectedStructureId;
              const cost = def.goldCost ?? 0;
              const canAfford = availableGold === null || availableGold >= cost;
              return (
                <chakra.button
                  key={def.id}
                  _hover={{ bg: 'var(--palisade-row-hover)' }}
                  alignItems="center"
                  aria-label={`${def.name}${availableGold !== null ? `, ${cost} gold` : ''}`}
                  aria-pressed={isSelected}
                  bg={
                    isSelected
                      ? 'linear-gradient(180deg, rgba(242, 190, 84, 0.32) 0%, rgba(201, 131, 28, 0.18) 100%)'
                      : 'var(--palisade-row-bg)'
                  }
                  borderColor={
                    isSelected
                      ? 'var(--palisade-gold-border)'
                      : 'var(--palisade-panel-border)'
                  }
                  borderRadius="lg"
                  borderWidth={isSelected ? '2px' : '1.5px'}
                  boxShadow={isSelected ? 'var(--palisade-gold-glow)' : 'none'}
                  cursor="pointer"
                  display="flex"
                  flexDirection="column"
                  gap={1}
                  opacity={canAfford ? 1 : 0.65}
                  p={1.5}
                  position="relative"
                  transition="background 140ms ease, border-color 140ms ease"
                  type="button"
                  onClick={() => onSelectStructure(isSelected ? null : def.id)}
                >
                  {def.tier && (
                    <Badge
                      bg="var(--palisade-panel-recessed)"
                      borderColor="var(--palisade-panel-border)"
                      borderRadius="sm"
                      borderWidth="1px"
                      color="var(--palisade-heading-accent)"
                      fontSize="9px"
                      fontWeight="800"
                      left={1}
                      px={1}
                      position="absolute"
                      top={1}
                    >
                      T{def.tier}
                    </Badge>
                  )}
                  <Box h="54px" w="54px">
                    <Image
                      alt={def.name}
                      h="full"
                      objectFit="contain"
                      src={def.thumbnailUrl ?? `/assets/ui/structures/${def.id}.webp`}
                      w="full"
                    />
                  </Box>
                  <Text
                    color="var(--palisade-heading)"
                    fontSize="10px"
                    fontWeight="800"
                    lineHeight="1.15"
                    textAlign="center"
                    textTransform="uppercase"
                  >
                    {def.name}
                  </Text>
                  {availableGold !== null && (
                    <HStack
                      color={
                        canAfford
                          ? 'var(--palisade-heading-accent)'
                          : isDark
                            ? '#f87171'
                            : '#b91c1c'
                      }
                      fontSize="10px"
                      fontWeight="800"
                      gap={0.5}
                    >
                      <Coins aria-hidden="true" size={10} />
                      <span>{cost}</span>
                    </HStack>
                  )}
                </chakra.button>
              );
            })}
          </Grid>
        )}
      </Box>

      {/* Selected Blueprint Inspector */}
      <Box
        bg="var(--palisade-panel-recessed)"
        borderTopColor="var(--palisade-panel-border-strong)"
        borderTopWidth="2px"
        p={3}
      >
        {selectedDef ? (
          <Stack gap={2.5}>
            <HStack align="center" gap={3}>
              <Box
                bg="var(--palisade-row-bg)"
                borderColor="var(--palisade-panel-border)"
                borderRadius="md"
                borderWidth="1.5px"
                flexShrink={0}
                h="56px"
                p={1}
                w="56px"
              >
                <Image
                  alt={selectedDef.name}
                  h="full"
                  objectFit="contain"
                  src={
                    selectedDef.thumbnailUrl ??
                    `/assets/ui/structures/${selectedDef.id}.webp`
                  }
                  w="full"
                />
              </Box>
              <Stack gap={0.5} minW={0}>
                <Text
                  color="var(--palisade-heading-accent)"
                  fontFamily="heading"
                  fontSize="xs"
                  fontWeight="800"
                  letterSpacing="0.06em"
                  textTransform="uppercase"
                >
                  {selectedDef.name}
                </Text>
                <Text color="var(--palisade-text-muted)" fontSize="11px" lineHeight="1.3">
                  {selectedDef.description}
                </Text>
                <HStack
                  color="var(--palisade-text)"
                  fontSize="11px"
                  fontWeight="700"
                  gap={2.5}
                  pt={0.5}
                >
                  <HStack gap={1}>
                    <Heart aria-hidden="true" color="#d64541" size={11} />
                    <span>{selectedDef.maxHp} HP</span>
                  </HStack>
                  {selectedDef.turret && (
                    <span>Range: {selectedDef.turret.rangeMeters}m</span>
                  )}
                  {availableGold !== null && selectedDef.goldCost !== undefined && (
                    <HStack color="var(--palisade-heading-accent)" gap={0.5}>
                      <Coins aria-hidden="true" size={11} />
                      <span>{selectedDef.goldCost}</span>
                    </HStack>
                  )}
                </HStack>
              </Stack>
            </HStack>

            <HStack gap={1.5}>
              <Button flex="1" size="xs" type="button" variant="stone" onClick={onDeselect}>
                <Undo2 aria-hidden="true" size={12} />
                Deselect [V]
              </Button>
              <Button flex="1" size="xs" type="button" variant="stone" onClick={onRotate}>
                <RotateCw aria-hidden="true" size={12} />
                {rotationDeg}° [R]
              </Button>
            </HStack>
          </Stack>
        ) : (
          <Stack gap={2}>
            <Text
              color="var(--palisade-heading-accent)"
              fontFamily="heading"
              fontSize="xs"
              fontWeight="800"
              textTransform="uppercase"
            >
              Select / Edit Mode
            </Text>
            <Text color="var(--palisade-text-muted)" fontSize="11px">
              Click any placed structure to upgrade or sell. Hold Shift + Click/Drag to multi-select for batch delete.
            </Text>
            {canDeleteSelected && onDeleteSelected && (
              <Button
                size="xs"
                type="button"
                variant="crimson"
                onClick={onDeleteSelected}
              >
                <Trash2 aria-hidden="true" size={12} />
                Delete Selected [Del]
              </Button>
            )}
          </Stack>
        )}
      </Box>

      {/* Quick Tips Footer */}
      <Box
        bg="var(--palisade-panel-bg-strong)"
        borderRadius="0 0 0 13px"
        borderTopColor="var(--palisade-panel-border)"
        borderTopWidth="1px"
        px={3}
        py={2}
      >
        <HStack
          color="var(--palisade-heading-accent)"
          fontSize="10px"
          fontWeight="800"
          gap={1}
          mb={1}
        >
          <Lightbulb aria-hidden="true" size={11} />
          <Text letterSpacing="0.06em" textTransform="uppercase">
            Quick Tips
          </Text>
        </HStack>
        <Stack color="var(--palisade-text-muted)" fontSize="10px" gap={0.5} lineHeight="1.25">
          <Text>• Drag to build multiple walls with preview</Text>
          <Text>• Hold Shift when building for box perimeter</Text>
          <Text>• Press (R) to rotate • Press (V) for Select Mode</Text>
          <Text>• Shift + Click/Drag in Select Mode to multi-delete</Text>
          <Text>• Press (B) to exit Build Interface</Text>
        </Stack>
      </Box>
    </Box>
  );
}
