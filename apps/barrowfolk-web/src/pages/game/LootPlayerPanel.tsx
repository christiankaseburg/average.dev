import { useState, type MouseEvent } from 'react';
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
  countLootableItems,
  type EquipmentSlot,
  type GearSlotId,
  type InventoryItem,
  type LootPlayerPayload,
  type PlayerSnapshot,
} from '@average.dev/barrowfolk-shared';
import { useItemThumbnails } from '../../hooks/useItemThumbnails';
import {
  BADGE_STYLES,
  PRIMARY_BUTTON_STYLES,
  SECONDARY_BUTTON_STYLES,
  UI_BORDER,
  UI_SURFACE,
  UI_TEXT,
} from '../../theme/uiTokens';
import { ItemSlotIcon, type ItemIconKey } from './inventory/ItemSlotIcon';
import { ItemTooltip, type TooltipItemInfo } from './inventory/ItemTooltip';

export interface LootPlayerPanelProps {
  targetPlayer: PlayerSnapshot;
  localPlayer: PlayerSnapshot;
  onLootPlayer: (payload: LootPlayerPayload) => void;
  onClose: () => void;
}

interface LootableEntry {
  key: string;
  label: string;
  iconKey: ItemIconKey;
  payload: LootPlayerPayload;
  canAutoEquip: boolean;
  tooltip: Omit<TooltipItemInfo, 'anchorY'>;
}

function buildWeaponTooltip(
  weapon: PlayerSnapshot['weapon'],
  actionHint: string
): Omit<TooltipItemInfo, 'anchorY'> {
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
  };
}

function buildEquipmentTooltip(
  slot: EquipmentSlot,
  actionHint: string
): Omit<TooltipItemInfo, 'anchorY'> {
  const meta = EQUIPMENT_SLOT_META[slot];
  const isQuiver = slot === 'quiver';
  const mitigationPct = Math.round(
    COMBAT_CONSTANTS.ARMOR_DAMAGE_REDUCTION_PER_PIECE * 100
  );
  return {
    title: meta.label,
    categoryLabel: isQuiver ? 'Utility' : meta.isArmor ? 'Armor' : 'Clothes',
    categoryTone: isQuiver ? 'amber' : meta.isArmor ? 'cyan' : 'neutral',
    description: meta.description,
    stats: [
      { label: 'Slot', value: meta.label },
      {
        label: isQuiver ? 'Effect' : 'Defense',
        value: isQuiver
          ? 'Required for Bow'
          : meta.isArmor
            ? `+${mitigationPct}% Armor`
            : 'Outfit',
      },
    ],
    actionHint,
  };
}

function canLootIntoEmptySlot(
  localPlayer: PlayerSnapshot,
  entry: { kind: 'weapon' | 'armor'; slot?: GearSlotId }
): boolean {
  if (entry.kind === 'weapon') {
    return localPlayer.weapon === 'unarmed';
  }
  if (!entry.slot || entry.slot === 'weapon') return false;
  return !localPlayer.equipment[entry.slot];
}

export function LootPlayerPanel({
  targetPlayer,
  localPlayer,
  onLootPlayer,
  onClose,
}: LootPlayerPanelProps) {
  const [tooltip, setTooltip] = useState<TooltipItemInfo | null>(null);
  const thumbnails = useItemThumbnails();

  const totalLootCount = countLootableItems(targetPlayer);
  const backpackFull = localPlayer.inventory.length >= INVENTORY_CONSTANTS.MAX_SLOTS;

  const weaponEntries: LootableEntry[] = [];
  if (targetPlayer.weapon !== 'unarmed') {
    const canEquip = canLootIntoEmptySlot(localPlayer, { kind: 'weapon' });
    weaponEntries.push({
      key: `equipped-weapon-${targetPlayer.weapon}`,
      label: WEAPON_DEFINITIONS[targetPlayer.weapon].label,
      iconKey: targetPlayer.weapon,
      canAutoEquip: canEquip,
      payload: {
        targetSessionId: targetPlayer.sessionId,
        source: 'equipped',
        slot: 'weapon',
        autoEquip: true,
      },
      tooltip: buildWeaponTooltip(
        targetPlayer.weapon,
        canEquip
          ? 'Click to take & equip'
          : backpackFull
            ? 'Backpack full'
            : 'Click to take into backpack'
      ),
    });
  }

  const quiverEntries: LootableEntry[] = [];
  const armorEntries: LootableEntry[] = [];
  const clothingEntries: LootableEntry[] = [];

  for (const def of GEAR_SLOT_DEFINITIONS) {
    if (def.id === 'weapon') continue;
    const slot = def.id as EquipmentSlot;
    if (!targetPlayer.equipment[slot]) continue;

    const canEquip = canLootIntoEmptySlot(localPlayer, { kind: 'armor', slot });
    const entry: LootableEntry = {
      key: `equipped-${slot}`,
      label: EQUIPMENT_SLOT_META[slot].label,
      iconKey: slot,
      canAutoEquip: canEquip,
      payload: {
        targetSessionId: targetPlayer.sessionId,
        source: 'equipped',
        slot,
        autoEquip: true,
      },
      tooltip: buildEquipmentTooltip(
        slot,
        canEquip
          ? 'Click to take & wear'
          : backpackFull
            ? 'Backpack full'
            : 'Click to take into backpack'
      ),
    };

    if (def.category === 'quiver') {
      quiverEntries.push(entry);
    } else if (def.category === 'armor') {
      armorEntries.push(entry);
    } else {
      clothingEntries.push(entry);
    }
  }

  const backpackEntries: LootableEntry[] = targetPlayer.inventory.map(
    (item: InventoryItem) => {
      const iconKey: ItemIconKey =
        item.kind === 'weapon' && item.weapon ? item.weapon : (item.slot ?? 'shirt');
      const canEquip =
        item.kind === 'weapon'
          ? canLootIntoEmptySlot(localPlayer, { kind: 'weapon' })
          : canLootIntoEmptySlot(localPlayer, { kind: 'armor', slot: item.slot });
      const actionHint = canEquip
        ? 'Click to take & equip'
        : backpackFull
          ? 'Backpack full'
          : 'Click to take into backpack';

      const baseTooltip =
        item.kind === 'weapon' && item.weapon
          ? buildWeaponTooltip(item.weapon, actionHint)
          : item.slot
            ? buildEquipmentTooltip(item.slot, actionHint)
            : {
                title: item.label,
                categoryLabel: 'Item',
                categoryTone: 'neutral' as const,
                description: 'Carryable arena item.',
                stats: [],
                actionHint,
              };

      return {
        key: `inv-${item.id}`,
        label: item.label,
        iconKey,
        canAutoEquip: canEquip,
        payload: {
          targetSessionId: targetPlayer.sessionId,
          source: 'inventory',
          itemId: item.id,
          autoEquip: true,
        },
        tooltip: baseTooltip,
      };
    }
  );

  const orderedEntries = [
    ...weaponEntries,
    ...quiverEntries,
    ...armorEntries,
    ...clothingEntries,
    ...backpackEntries,
  ];

  const handleLootAll = (): void => {
    let remainingSpace = Math.max(
      0,
      INVENTORY_CONSTANTS.MAX_SLOTS - localPlayer.inventory.length
    );
    let hasWeaponSlotFree = localPlayer.weapon === 'unarmed';
    const freeEquipSlots = new Set<EquipmentSlot>();
    for (const def of GEAR_SLOT_DEFINITIONS) {
      if (def.id === 'weapon') continue;
      const slot = def.id as EquipmentSlot;
      if (!localPlayer.equipment[slot]) freeEquipSlots.add(slot);
    }

    const processEntry = (entry: LootableEntry): void => {
      const targetSlot = entry.payload.slot;
      const invItem =
        entry.payload.source === 'inventory'
          ? targetPlayer.inventory.find((i) => i.id === entry.payload.itemId)
          : undefined;
      const resolvesToWeapon =
        targetSlot === 'weapon' || (invItem?.kind === 'weapon' && Boolean(invItem.weapon));
      const resolvesToSlot =
        targetSlot && targetSlot !== 'weapon'
          ? (targetSlot as EquipmentSlot)
          : invItem?.kind === 'armor'
            ? invItem.slot
            : undefined;

      if (resolvesToWeapon && hasWeaponSlotFree) {
        hasWeaponSlotFree = false;
        onLootPlayer(entry.payload);
        return;
      }

      if (resolvesToSlot && freeEquipSlots.has(resolvesToSlot)) {
        freeEquipSlots.delete(resolvesToSlot);
        onLootPlayer(entry.payload);
        return;
      }

      if (remainingSpace > 0) {
        remainingSpace -= 1;
        onLootPlayer(entry.payload);
      }
    };

    for (const entry of orderedEntries) {
      processEntry(entry);
    }
  };

  const canLootAny = orderedEntries.some((entry) => entry.canAutoEquip || !backpackFull);

  const getAnchorY = (event: MouseEvent<HTMLElement>): number =>
    event.currentTarget.getBoundingClientRect().top;

  return (
    <>
      <Box
        position="fixed"
        top={{ base: 2, sm: 4 }}
        left={{ base: 2, sm: 4 }}
        bottom={{ base: 2, sm: 4 }}
        w={{ base: 'calc(100vw - 16px)', sm: '356px' }}
        zIndex={42}
        overflowY="auto"
        p={4}
        borderRadius="2xl"
        border="1px solid"
        borderColor={UI_BORDER.strong}
        bg={UI_SURFACE.panelSolid}
        boxShadow="0 18px 42px rgba(74, 54, 32, 0.28)"
        data-testid="loot-player-drawer"
        onPointerDown={(event) => event.stopPropagation()}
        onPointerUp={(event) => event.stopPropagation()}
        onMouseLeave={() => setTooltip(null)}
      >
        <Stack gap={4}>
          <Flex justify="space-between" align="flex-start" gap={2}>
            <Stack gap={0.5} minW={0}>
              <Heading
                as="h2"
                size="md"
                fontFamily="var(--font-display)"
                letterSpacing="0.06em"
                color={UI_TEXT.heading}
                truncate
              >
                Loot · {targetPlayer.name}
              </Heading>
              <Text fontSize="2xs" color={UI_TEXT.secondary}>
                Click any item to take weapons, armor, or clothes
              </Text>
            </Stack>
            <Button size="xs" {...SECONDARY_BUTTON_STYLES} onClick={onClose} flexShrink={0}>
              Close [E]
            </Button>
          </Flex>

          <HStack justify="space-between" gap={2} flexWrap="wrap">
            <HStack gap={1.5}>
              <Badge
                size="xs"
                borderWidth="1px"
                {...(totalLootCount > 0 ? BADGE_STYLES.amber : BADGE_STYLES.neutral)}
              >
                {totalLootCount > 0 ? `${totalLootCount} left` : 'Empty'}
              </Badge>
              <Badge
                size="xs"
                borderWidth="1px"
                {...(backpackFull ? BADGE_STYLES.red : BADGE_STYLES.neutral)}
              >
                Backpack {localPlayer.inventory.length}/{INVENTORY_CONSTANTS.MAX_SLOTS}
              </Badge>
            </HStack>

            <Button
              size="xs"
              {...(canLootAny ? PRIMARY_BUTTON_STYLES : SECONDARY_BUTTON_STYLES)}
              disabled={!canLootAny}
              onClick={handleLootAll}
            >
              Loot All
            </Button>
          </HStack>

          <Separator borderColor={UI_BORDER.subtle} />

          {totalLootCount === 0 ? (
            <Box
              p={6}
              borderRadius="xl"
              border="1px dashed"
              borderColor={UI_BORDER.subtle}
              bg={UI_SURFACE.slotEmpty}
              textAlign="center"
              data-testid="loot-empty-state"
            >
              <Text fontSize="sm" fontWeight="700" color={UI_TEXT.heading}>
                Stripped Empty
              </Text>
              <Text fontSize="xs" color={UI_TEXT.secondary} mt={1}>
                Nothing remains on {targetPlayer.name}.
              </Text>
            </Box>
          ) : (
            <Stack gap={3.5}>
              {weaponEntries.length > 0 && (
                <LootSection
                  title="Weapon"
                  entries={weaponEntries}
                  columns={1}
                  thumbnails={thumbnails}
                  backpackFull={backpackFull}
                  onLootPlayer={onLootPlayer}
                  onHover={(entry, event) =>
                    setTooltip({ ...entry.tooltip, anchorY: getAnchorY(event) })
                  }
                  onHoverEnd={() => setTooltip(null)}
                />
              )}

              {quiverEntries.length > 0 && (
                <LootSection
                  title="Quiver"
                  entries={quiverEntries}
                  columns={1}
                  thumbnails={thumbnails}
                  backpackFull={backpackFull}
                  onLootPlayer={onLootPlayer}
                  onHover={(entry, event) =>
                    setTooltip({ ...entry.tooltip, anchorY: getAnchorY(event) })
                  }
                  onHoverEnd={() => setTooltip(null)}
                />
              )}

              {armorEntries.length > 0 && (
                <LootSection
                  title="Armor"
                  entries={armorEntries}
                  columns={2}
                  thumbnails={thumbnails}
                  backpackFull={backpackFull}
                  onLootPlayer={onLootPlayer}
                  onHover={(entry, event) =>
                    setTooltip({ ...entry.tooltip, anchorY: getAnchorY(event) })
                  }
                  onHoverEnd={() => setTooltip(null)}
                />
              )}

              {clothingEntries.length > 0 && (
                <LootSection
                  title="Clothes"
                  entries={clothingEntries}
                  columns={4}
                  thumbnails={thumbnails}
                  backpackFull={backpackFull}
                  onLootPlayer={onLootPlayer}
                  onHover={(entry, event) =>
                    setTooltip({ ...entry.tooltip, anchorY: getAnchorY(event) })
                  }
                  onHoverEnd={() => setTooltip(null)}
                />
              )}

              {backpackEntries.length > 0 && (
                <LootSection
                  title="Backpack"
                  entries={backpackEntries}
                  columns={3}
                  thumbnails={thumbnails}
                  backpackFull={backpackFull}
                  onLootPlayer={onLootPlayer}
                  onHover={(entry, event) =>
                    setTooltip({ ...entry.tooltip, anchorY: getAnchorY(event) })
                  }
                  onHoverEnd={() => setTooltip(null)}
                />
              )}
            </Stack>
          )}
        </Stack>
      </Box>

      <ItemTooltip info={tooltip} side="left" />
    </>
  );
}

interface LootSectionProps {
  title: string;
  entries: LootableEntry[];
  columns: number;
  thumbnails: Record<string, string>;
  backpackFull: boolean;
  onLootPlayer: (payload: LootPlayerPayload) => void;
  onHover: (entry: LootableEntry, event: MouseEvent<HTMLElement>) => void;
  onHoverEnd: () => void;
}

function LootSection({
  title,
  entries,
  columns,
  thumbnails,
  backpackFull,
  onLootPlayer,
  onHover,
  onHoverEnd,
}: LootSectionProps) {
  return (
    <Box>
      <Text
        fontSize="2xs"
        fontWeight="700"
        letterSpacing="0.08em"
        textTransform="uppercase"
        color={UI_TEXT.secondary}
        mb={1.5}
      >
        {title}
      </Text>
      <Grid templateColumns={`repeat(${columns}, 1fr)`} gap={2}>
        {entries.map((entry) => {
          const disabled = backpackFull && !entry.canAutoEquip;
          const actionLabel = entry.canAutoEquip ? 'Equip' : 'Take';

          return (
            <Button
              key={entry.key}
              type="button"
              unstyled
              disabled={disabled}
              data-testid={`loot-item-${entry.key}`}
              onClick={() => onLootPlayer(entry.payload)}
              onMouseEnter={(event) => onHover(entry, event)}
              onMouseLeave={onHoverEnd}
              display="flex"
              flexDirection={columns === 1 ? 'row' : 'column'}
              alignItems="center"
              justifyContent={columns === 1 ? 'space-between' : 'center'}
              gap={columns === 1 ? 3 : 1}
              p={2}
              minH={columns === 1 ? '64px' : '90px'}
              borderRadius="lg"
              border="1px solid"
              borderColor={disabled ? UI_BORDER.subtle : UI_BORDER.strong}
              bg={disabled ? UI_SURFACE.slotEmpty : UI_SURFACE.slotEquipped}
              opacity={disabled ? 0.55 : 1}
              cursor={disabled ? 'not-allowed' : 'pointer'}
              _hover={disabled ? undefined : { borderColor: '#2f5d3a', bg: '#efe0be' }}
              transition="border-color 120ms ease, background 120ms ease"
            >
              <HStack gap={columns === 1 ? 3 : 0} flexDirection={columns === 1 ? 'row' : 'column'} minW={0}>
                <Flex
                  w={columns === 1 ? '48px' : '42px'}
                  h={columns === 1 ? '48px' : '42px'}
                  borderRadius="md"
                  bg={UI_SURFACE.thumbnailWell}
                  border="1px solid"
                  borderColor="rgba(92, 68, 42, 0.35)"
                  align="center"
                  justify="center"
                  flexShrink={0}
                >
                  <ItemSlotIcon
                    iconKey={entry.iconKey}
                    color="#231a11"
                    size={columns === 1 ? 40 : 34}
                    thumbnailUrl={thumbnails[entry.iconKey]}
                    label={entry.label}
                  />
                </Flex>
                <Text
                  fontSize="2xs"
                  fontWeight="700"
                  color={UI_TEXT.primary}
                  textAlign={columns === 1 ? 'left' : 'center'}
                  lineHeight="1.15"
                  maxW="full"
                  truncate
                >
                  {entry.label}
                </Text>
              </HStack>

              <Badge
                size="xs"
                borderWidth="1px"
                {...(entry.canAutoEquip ? BADGE_STYLES.green : BADGE_STYLES.neutral)}
              >
                {disabled ? 'Full' : actionLabel}
              </Badge>
            </Button>
          );
        })}
      </Grid>
    </Box>
  );
}
