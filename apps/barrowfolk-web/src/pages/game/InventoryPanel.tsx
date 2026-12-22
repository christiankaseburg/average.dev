import { useState, type DragEvent, type MouseEvent } from 'react';
import {
  Badge,
  Box,
  Button,
  Flex,
  Grid,
  Heading,
  HStack,
  Separator,
  Stack,
  Text,
} from '@chakra-ui/react';
import {
  COMBAT_CONSTANTS,
  EQUIPMENT_SLOT_META,
  GEAR_SLOT_DEFINITIONS,
  INVENTORY_CONSTANTS,
  WEAPON_DEFINITIONS,
  computeDamageReduction,
  isRemovableGearSlot,
  type DropItemPayload,
  type EquipmentSlot,
  type GearSlotCategory,
  type GearSlotDefinition,
  type GearSlotId,
  type InventoryItem,
  type PlayerSnapshot,
} from '@average.dev/barrowfolk-shared';
import { useItemThumbnails } from '../../hooks/useItemThumbnails';
import {
  BADGE_STYLES,
  SECONDARY_BUTTON_STYLES,
  UI_BORDER,
  UI_SURFACE,
  UI_TEXT,
} from '../../theme/uiTokens';
import { ItemSlotIcon, type ItemIconKey } from './inventory/ItemSlotIcon';
import { ItemTooltip, type TooltipItemInfo } from './inventory/ItemTooltip';

const DRAG_DATA_MIME = 'application/x-barrowfolk-item';

interface DragTransferData {
  source: 'inventory' | 'equipped';
  itemId?: string;
  slot?: GearSlotId;
  targetSlot?: GearSlotId;
}

function readDragPayload(event: DragEvent<HTMLElement>): DragTransferData | null {
  try {
    const raw = event.dataTransfer.getData(DRAG_DATA_MIME);
    if (!raw) return null;
    return JSON.parse(raw) as DragTransferData;
  } catch {
    return null;
  }
}

function buildWeaponTooltip(
  weapon: PlayerSnapshot['weapon'],
  actionHint: string,
  anchorY: number
): TooltipItemInfo {
  const def = WEAPON_DEFINITIONS[weapon];
  return {
    title: def.label,
    categoryLabel: 'Weapon',
    categoryTone: 'amber',
    description: def.description,
    stats: [
      { label: 'Damage', value: `${def.damage}` },
      { label: 'Range', value: `${def.range}m` },
      { label: 'Style', value: def.attackStyle === 'charged_ranged' ? 'Ranged' : 'Melee' },
      { label: 'Cooldown', value: `${(def.cooldownMs / 1000).toFixed(2)}s` },
    ],
    actionHint,
    anchorY,
  };
}

function buildSlotTooltip(
  slot: EquipmentSlot,
  equipped: boolean,
  actionHint: string,
  anchorY: number
): TooltipItemInfo {
  const meta = EQUIPMENT_SLOT_META[slot];
  const isQuiver = slot === 'quiver';
  const mitigationPct = Math.round(
    COMBAT_CONSTANTS.ARMOR_DAMAGE_REDUCTION_PER_PIECE * 100
  );
  return {
    title: meta.label,
    categoryLabel: isQuiver ? 'Utility' : meta.isArmor ? 'Armor' : 'Outfit',
    categoryTone: isQuiver ? 'amber' : meta.isArmor ? 'cyan' : 'neutral',
    description: equipped
      ? meta.description
      : `Empty ${meta.label.toLowerCase()} slot. ${meta.description}`,
    stats: [
      { label: 'Slot', value: meta.label },
      {
        label: isQuiver ? 'Effect' : 'Defense',
        value: isQuiver
          ? 'Required for Bow'
          : meta.isArmor
            ? `+${mitigationPct}% Armor`
            : 'Cosmetic',
      },
    ],
    actionHint,
    anchorY,
  };
}

function buildBackpackTooltip(item: InventoryItem, anchorY: number): TooltipItemInfo {
  if (item.kind === 'weapon' && item.weapon) {
    return buildWeaponTooltip(
      item.weapon,
      'Click to equip · Drag to Weapon slot or left onto ground to drop',
      anchorY
    );
  }
  if (item.slot) {
    return buildSlotTooltip(
      item.slot,
      true,
      `Click to equip · Drag to ${EQUIPMENT_SLOT_META[item.slot].label} slot or left to drop`,
      anchorY
    );
  }
  return {
    title: item.label,
    categoryLabel: 'Item',
    categoryTone: 'neutral',
    description: 'Carryable arena item.',
    stats: [],
    actionHint: 'Click to equip · Drag left onto ground to drop',
    anchorY,
  };
}

export interface InventoryPanelProps {
  player: PlayerSnapshot;
  onEquipFromInventory: (itemId: string) => void;
  onUnequipSlot: (slot: GearSlotId) => void;
  onDropItem: (payload: DropItemPayload) => void;
  onClose: () => void;
}

export function InventoryPanel({
  player,
  onEquipFromInventory,
  onUnequipSlot,
  onDropItem,
  onClose,
}: InventoryPanelProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isDropZoneActive, setIsDropZoneActive] = useState(false);
  const [tooltip, setTooltip] = useState<TooltipItemInfo | null>(null);
  const thumbnails = useItemThumbnails();
  const armorPct = Math.round(computeDamageReduction(player.equipment) * 100);

  const groupedSlots: Record<GearSlotCategory, GearSlotDefinition[]> = {
    weapon: [],
    quiver: [],
    armor: [],
    clothing: [],
  };
  for (const def of GEAR_SLOT_DEFINITIONS) {
    groupedSlots[def.category].push(def);
  }

  const startDrag = (event: DragEvent<HTMLElement>, data: DragTransferData): void => {
    event.dataTransfer.setData(DRAG_DATA_MIME, JSON.stringify(data));
    event.dataTransfer.effectAllowed = 'move';
    setTooltip(null);
    setIsDragging(true);
  };

  const endDrag = (): void => {
    setIsDragging(false);
    setIsDropZoneActive(false);
  };

  const handleBackdropDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setIsDropZoneActive(false);
    setIsDragging(false);
    setTooltip(null);

    const data = readDragPayload(event);
    if (!data) return;

    if (data.source === 'inventory' && data.itemId) {
      onDropItem({ source: 'inventory', itemId: data.itemId });
    } else if (data.source === 'equipped' && data.slot) {
      onDropItem({ source: 'equipped', slot: data.slot });
    }
  };

  const handleSlotDrop = (
    event: DragEvent<HTMLElement>,
    expectedSlot: GearSlotId
  ): void => {
    event.preventDefault();
    event.stopPropagation();
    setIsDropZoneActive(false);
    setIsDragging(false);

    const data = readDragPayload(event);
    if (!data || data.source !== 'inventory' || !data.itemId) return;
    if (data.targetSlot && data.targetSlot !== expectedSlot) return;

    onEquipFromInventory(data.itemId);
  };

  const isSlotEquipped = (slot: GearSlotId): boolean => {
    if (slot === 'weapon') return player.weapon !== 'unarmed';
    return Boolean(player.equipment[slot as EquipmentSlot]);
  };

  const getSlotIconKey = (slot: GearSlotId): ItemIconKey => {
    if (slot === 'weapon') return player.weapon;
    return slot as EquipmentSlot;
  };

  const getSlotHoverInfo = (
    slot: GearSlotId,
    anchorY: number
  ): TooltipItemInfo => {
    if (slot === 'weapon') {
      return buildWeaponTooltip(
        player.weapon,
        player.weapon !== 'unarmed'
          ? 'Click to unequip · Drag left onto ground to drop'
          : 'Pick up a Sword or Bow to arm yourself',
        anchorY
      );
    }
    const equipped = isSlotEquipped(slot);
    const removable = isRemovableGearSlot(slot);
    const actionHint = !removable
      ? 'Starter outfit · Always worn (cannot be removed)'
      : equipped
        ? 'Click to unequip · Drag left onto ground to drop'
        : 'Pick up matching gear in the arena to equip';
    return buildSlotTooltip(slot as EquipmentSlot, equipped, actionHint, anchorY);
  };

  const getAnchorY = (event: MouseEvent<HTMLElement>): number =>
    event.currentTarget.getBoundingClientRect().top;

  const emptyBackpackSlots = Math.max(
    0,
    INVENTORY_CONSTANTS.MAX_SLOTS - player.inventory.length
  );

  return (
    <>
      {/* Transparent drop-to-ground zone covering the arena left of the drawer */}
      <Box
        position="fixed"
        top={0}
        left={0}
        bottom={0}
        right={{ base: 0, sm: '372px' }}
        zIndex={35}
        pointerEvents={isDragging ? 'auto' : 'none'}
        bg={isDropZoneActive ? 'rgba(155, 44, 44, 0.18)' : 'transparent'}
        border={isDropZoneActive ? '2px dashed rgba(155, 44, 44, 0.75)' : 'none'}
        display="flex"
        alignItems="center"
        justifyContent="center"
        data-testid="inventory-drop-backdrop"
        onDragOver={(event) => {
          event.preventDefault();
          if (isDragging) setIsDropZoneActive(true);
        }}
        onDragLeave={(event) => {
          if (event.currentTarget === event.target) {
            setIsDropZoneActive(false);
          }
        }}
        onDrop={handleBackdropDrop}
      >
        {isDragging && (
          <Box
            px={5}
            py={2.5}
            borderRadius="full"
            border="1px solid"
            borderColor={UI_BORDER.danger}
            bg="#9b2c2c"
            color="#fffaf0"
            fontSize="sm"
            fontWeight="700"
            boxShadow="0 10px 26px rgba(74, 54, 32, 0.28)"
            pointerEvents="none"
          >
            Release here to drop item on the ground
          </Box>
        )}
      </Box>

      {/* Right-Docked Gear & Inventory Drawer */}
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
        data-testid="inventory-drawer"
        onPointerDown={(event) => event.stopPropagation()}
        onPointerUp={(event) => event.stopPropagation()}
        onMouseLeave={() => setTooltip(null)}
      >
        <Stack gap={4}>
          {/* Header */}
          <Flex justify="space-between" align="center" gap={2}>
            <Stack gap={0.5}>
              <Heading
                as="h2"
                size="md"
                fontFamily="var(--font-display)"
                letterSpacing="0.06em"
                color={UI_TEXT.heading}
              >
                Inventory
              </Heading>
              <Text fontSize="2xs" color={UI_TEXT.secondary}>
                Hover any item for details · Drag left to drop
              </Text>
            </Stack>
            <Button size="xs" {...SECONDARY_BUTTON_STYLES} onClick={onClose}>
              Close [I]
            </Button>
          </Flex>

          {/* Top Section: Equipped Gear Object Slots */}
          <Box
            p={3}
            borderRadius="xl"
            border="1px solid"
            borderColor={UI_BORDER.subtle}
            bg={UI_SURFACE.cardMuted}
          >
            <Stack gap={3}>
              <HStack justify="space-between">
                <Text
                  fontSize="xs"
                  fontWeight="700"
                  letterSpacing="0.08em"
                  textTransform="uppercase"
                  color={UI_TEXT.accent}
                >
                  Equipped
                </Text>
                <Badge size="xs" borderWidth="1px" {...BADGE_STYLES.cyan}>
                  {armorPct}% Armor
                </Badge>
              </HStack>

              <GearSlotGrid
                label="Weapon"
                definitions={groupedSlots.weapon}
                columns={1}
                thumbnails={thumbnails}
                isSlotEquipped={isSlotEquipped}
                getSlotIconKey={getSlotIconKey}
                getSlotLabel={(slot) =>
                  slot === 'weapon' ? WEAPON_DEFINITIONS[player.weapon].label : EQUIPMENT_SLOT_META[slot as EquipmentSlot].label
                }
                onUnequipSlot={onUnequipSlot}
                onStartDrag={startDrag}
                onEndDrag={endDrag}
                onSlotDrop={handleSlotDrop}
                onHoverSlot={(slot, event) =>
                  setTooltip(getSlotHoverInfo(slot, getAnchorY(event)))
                }
                onHoverEnd={() => setTooltip(null)}
              />

              <GearSlotGrid
                label="Quiver"
                definitions={groupedSlots.quiver}
                columns={1}
                thumbnails={thumbnails}
                isSlotEquipped={isSlotEquipped}
                getSlotIconKey={getSlotIconKey}
                getSlotLabel={(slot) =>
                  EQUIPMENT_SLOT_META[slot as EquipmentSlot].label
                }
                onUnequipSlot={onUnequipSlot}
                onStartDrag={startDrag}
                onEndDrag={endDrag}
                onSlotDrop={handleSlotDrop}
                onHoverSlot={(slot, event) =>
                  setTooltip(getSlotHoverInfo(slot, getAnchorY(event)))
                }
                onHoverEnd={() => setTooltip(null)}
              />

              <GearSlotGrid
                label="Armor"
                definitions={groupedSlots.armor}
                columns={4}
                thumbnails={thumbnails}
                isSlotEquipped={isSlotEquipped}
                getSlotIconKey={getSlotIconKey}
                getSlotLabel={(slot) =>
                  EQUIPMENT_SLOT_META[slot as EquipmentSlot].label
                }
                onUnequipSlot={onUnequipSlot}
                onStartDrag={startDrag}
                onEndDrag={endDrag}
                onSlotDrop={handleSlotDrop}
                onHoverSlot={(slot, event) =>
                  setTooltip(getSlotHoverInfo(slot, getAnchorY(event)))
                }
                onHoverEnd={() => setTooltip(null)}
              />

              <GearSlotGrid
                label="Base Outfit"
                definitions={groupedSlots.clothing}
                columns={4}
                thumbnails={thumbnails}
                isSlotEquipped={isSlotEquipped}
                getSlotIconKey={getSlotIconKey}
                getSlotLabel={(slot) =>
                  EQUIPMENT_SLOT_META[slot as EquipmentSlot].label
                }
                onUnequipSlot={onUnequipSlot}
                onStartDrag={startDrag}
                onEndDrag={endDrag}
                onSlotDrop={handleSlotDrop}
                onHoverSlot={(slot, event) =>
                  setTooltip(getSlotHoverInfo(slot, getAnchorY(event)))
                }
                onHoverEnd={() => setTooltip(null)}
              />
            </Stack>
          </Box>

          <Separator borderColor={UI_BORDER.subtle} />

          {/* Bottom Section: Backpack Items */}
          <Stack gap={2.5}>
            <HStack justify="space-between">
              <Text
                fontSize="xs"
                fontWeight="700"
                letterSpacing="0.08em"
                textTransform="uppercase"
                color={UI_TEXT.accent}
              >
                Backpack
              </Text>
              <Badge size="xs" borderWidth="1px" {...BADGE_STYLES.neutral}>
                {player.inventory.length} / {INVENTORY_CONSTANTS.MAX_SLOTS}
              </Badge>
            </HStack>

            <Grid templateColumns="repeat(4, 1fr)" gap={2}>
              {player.inventory.map((item) => {
                const iconKey: ItemIconKey =
                  item.kind === 'weapon' && item.weapon ? item.weapon : (item.slot ?? 'shirt');
                return (
                  <BackpackObjectSlot
                    key={item.id}
                    item={item}
                    thumbnailUrl={thumbnails[iconKey]}
                    onEquip={() => onEquipFromInventory(item.id)}
                    onDrop={() => onDropItem({ source: 'inventory', itemId: item.id })}
                    onDragStart={(event) =>
                      startDrag(event, {
                        source: 'inventory',
                        itemId: item.id,
                        targetSlot: item.kind === 'weapon' ? 'weapon' : item.slot,
                      })
                    }
                    onDragEnd={endDrag}
                    onMouseEnter={(event) =>
                      setTooltip(buildBackpackTooltip(item, getAnchorY(event)))
                    }
                    onMouseLeave={() => setTooltip(null)}
                  />
                );
              })}

              {Array.from({ length: emptyBackpackSlots }).map((_, idx) => (
                <Flex
                  key={`empty-${idx}`}
                  minH="84px"
                  borderRadius="lg"
                  border="1px dashed"
                  borderColor={UI_BORDER.subtle}
                  bg={UI_SURFACE.slotEmpty}
                  align="center"
                  justify="center"
                >
                  <Text fontSize="2xs" color={UI_TEXT.muted}>
                    —
                  </Text>
                </Flex>
              ))}
            </Grid>
          </Stack>
        </Stack>
      </Box>

      {/* Hover Tooltip rendered left of the drawer */}
      <ItemTooltip info={tooltip} />
    </>
  );
}

interface GearSlotGridProps {
  label: string;
  definitions: GearSlotDefinition[];
  columns: number;
  thumbnails: Record<string, string>;
  isSlotEquipped: (slot: GearSlotId) => boolean;
  getSlotIconKey: (slot: GearSlotId) => ItemIconKey;
  getSlotLabel: (slot: GearSlotId) => string;
  onUnequipSlot: (slot: GearSlotId) => void;
  onStartDrag: (event: DragEvent<HTMLElement>, data: DragTransferData) => void;
  onEndDrag: () => void;
  onSlotDrop: (event: DragEvent<HTMLElement>, slot: GearSlotId) => void;
  onHoverSlot: (slot: GearSlotId, event: MouseEvent<HTMLElement>) => void;
  onHoverEnd: () => void;
}

function GearSlotGrid({
  label,
  definitions,
  columns,
  thumbnails,
  isSlotEquipped,
  getSlotIconKey,
  getSlotLabel,
  onUnequipSlot,
  onStartDrag,
  onEndDrag,
  onSlotDrop,
  onHoverSlot,
  onHoverEnd,
}: GearSlotGridProps) {
  return (
    <Box>
      <Text fontSize="2xs" fontWeight="600" color={UI_TEXT.secondary} textTransform="uppercase" mb={1.5}>
        {label}
      </Text>
      <Grid templateColumns={`repeat(${columns}, 1fr)`} gap={2}>
        {definitions.map((def) => {
          const equipped = isSlotEquipped(def.id);
          const removable = isRemovableGearSlot(def.id);
          const canInteract = equipped && removable;
          const iconColor = equipped ? '#231a11' : '#52402d';

          const borderColor = !equipped
            ? UI_BORDER.subtle
            : UI_BORDER.strong;

          return (
            <Flex
              key={def.id}
              direction={columns === 1 ? 'row' : 'column'}
              draggable={canInteract}
              onDragStart={(event) =>
                canInteract && onStartDrag(event, { source: 'equipped', slot: def.id })
              }
              onDragEnd={onEndDrag}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => onSlotDrop(event, def.id)}
              onClick={() => canInteract && onUnequipSlot(def.id)}
              onMouseEnter={(event) => onHoverSlot(def.id, event)}
              onMouseLeave={onHoverEnd}
              p={2}
              minH={columns === 1 ? '64px' : '82px'}
              borderRadius="lg"
              border="1px solid"
              borderColor={borderColor}
              bg={equipped ? UI_SURFACE.slotEquipped : UI_SURFACE.slotEmpty}
              align="center"
              justify={columns === 1 ? 'flex-start' : 'center'}
              gap={columns === 1 ? 3 : 1.5}
              cursor={canInteract ? 'grab' : 'default'}
              _hover={{ borderColor: '#2f5d3a', bg: '#efe0be' }}
              transition="border-color 120ms ease, background 120ms ease"
              data-testid={`gear-slot-${def.id}`}
            >
              <Flex
                w={columns === 1 ? '50px' : '46px'}
                h={columns === 1 ? '50px' : '46px'}
                borderRadius="md"
                bg={equipped ? UI_SURFACE.thumbnailWell : UI_SURFACE.thumbnailWellEmpty}
                border="1px solid"
                borderColor={equipped ? 'rgba(92, 68, 42, 0.35)' : 'rgba(92, 68, 42, 0.24)'}
                align="center"
                justify="center"
                flexShrink={0}
              >
                <ItemSlotIcon
                  iconKey={getSlotIconKey(def.id)}
                  color={iconColor}
                  size={columns === 1 ? 42 : 38}
                  thumbnailUrl={thumbnails[getSlotIconKey(def.id)]}
                  label={getSlotLabel(def.id)}
                  dimmed={!equipped}
                />
              </Flex>
              <Stack gap={0} align={columns === 1 ? 'flex-start' : 'center'} minW={0}>
                <Text
                  fontSize={columns === 1 ? 'xs' : '2xs'}
                  fontWeight={equipped ? '700' : '500'}
                  color={equipped ? UI_TEXT.primary : UI_TEXT.muted}
                  textAlign={columns === 1 ? 'left' : 'center'}
                  lineHeight="1.15"
                  truncate
                  maxW="full"
                >
                  {getSlotLabel(def.id)}
                </Text>
                {columns === 1 && (
                  <Text fontSize="2xs" color={UI_TEXT.secondary}>
                    {equipped
                      ? 'Equipped — Click to unequip'
                      : def.id === 'quiver'
                        ? 'Required to fire Bow'
                        : 'No weapon equipped'}
                  </Text>
                )}
              </Stack>
            </Flex>
          );
        })}
      </Grid>
    </Box>
  );
}

interface BackpackObjectSlotProps {
  item: InventoryItem;
  thumbnailUrl?: string;
  onEquip: () => void;
  onDrop: () => void;
  onDragStart: (event: DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
  onMouseEnter: (event: MouseEvent<HTMLElement>) => void;
  onMouseLeave: () => void;
}

function BackpackObjectSlot({
  item,
  thumbnailUrl,
  onEquip,
  onDrop,
  onDragStart,
  onDragEnd,
  onMouseEnter,
  onMouseLeave,
}: BackpackObjectSlotProps) {
  const isWeapon = item.kind === 'weapon';
  const iconKey: ItemIconKey =
    isWeapon && item.weapon ? item.weapon : (item.slot ?? 'shirt');

  return (
    <Box
      position="relative"
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={onEquip}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      minH="84px"
      p={1.5}
      borderRadius="lg"
      border="1px solid"
      borderColor={UI_BORDER.strong}
      bg={UI_SURFACE.slotEquipped}
      display="flex"
      flexDirection="column"
      alignItems="center"
      justifyContent="center"
      gap={1}
      cursor="grab"
      _hover={{ borderColor: '#2f5d3a', bg: '#efe0be' }}
      transition="border-color 120ms ease, background 120ms ease"
      data-testid={`inventory-item-${item.id}`}
    >
      <Button
        aria-label={`Drop ${item.label}`}
        title={`Drop ${item.label}`}
        size="2xs"
        position="absolute"
        top="3px"
        right="3px"
        minW="16px"
        h="16px"
        p={0}
        borderRadius="full"
        bg="#fff7e6"
        border="1px solid"
        borderColor="#b89c72"
        color="#231a11"
        fontSize="2xs"
        fontWeight="700"
        _hover={{ bg: '#9b2c2c', borderColor: '#742a2a', color: '#fffaf0' }}
        onClick={(event) => {
          event.stopPropagation();
          onDrop();
        }}
      >
        ×
      </Button>
      <Flex
        w="48px"
        h="48px"
        borderRadius="md"
        bg={UI_SURFACE.thumbnailWell}
        border="1px solid"
        borderColor="rgba(92, 68, 42, 0.35)"
        align="center"
        justify="center"
      >
        <ItemSlotIcon
          iconKey={iconKey}
          color="#231a11"
          size={40}
          thumbnailUrl={thumbnailUrl}
          label={item.label}
        />
      </Flex>
      <Text
        fontSize="2xs"
        fontWeight="600"
        color={UI_TEXT.primary}
        textAlign="center"
        lineHeight="1.1"
        maxW="full"
        truncate
      >
        {item.label}
      </Text>
    </Box>
  );
}
