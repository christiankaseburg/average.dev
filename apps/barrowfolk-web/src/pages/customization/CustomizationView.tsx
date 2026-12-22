import { useEffect, useState } from 'react';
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
  DEFAULT_COLOR_HEX,
  GEAR_SLOT_DEFINITIONS,
  type CharacterColorScheme,
  type EquipmentLoadout,
  type EquipmentSlot,
  type GearSlotCategory,
  type GearSlotDefinition,
  type GearSlotId,
  type PlayerAction,
  type WeaponType,
} from '@average.dev/barrowfolk-shared';
import { CharacterPreviewCanvas } from '../../components/customization/CharacterPreviewCanvas';
import {
  ARMOR_COLOR_SWATCHES,
  CLOTHING_COLOR_SWATCHES,
  CUSTOMIZATION_ANIMATIONS,
  SKIN_COLOR_SWATCHES,
  type AnimationPlaybackMode,
  type AnimationSpeedMode,
  type ColorSwatchOption,
  type SlotOption,
} from '../../hooks/useCharacterCustomization';
import { useThrottledCallback } from '../../hooks/useThrottledCallback';
import {
  BADGE_STYLES,
  PRIMARY_BUTTON_STYLES,
  SECONDARY_BUTTON_STYLES,
  UI_BORDER,
  UI_SURFACE,
  UI_TEXT,
} from '../../theme/uiTokens';
import { ItemSlotIcon, type ItemIconKey } from '../game/inventory/ItemSlotIcon';

const SPEED_OPTIONS: ReadonlyArray<{ id: AnimationSpeedMode; label: string }> = [
  { id: '0.5x', label: '0.5×' },
  { id: '1x', label: '1×' },
  { id: 'game', label: 'Game' },
];

const COLOR_THROTTLE_MS = 60;

export interface CustomizationViewProps {
  equipment: EquipmentLoadout;
  weapon: WeaponType;
  colors: CharacterColorScheme;
  action: PlayerAction;
  playbackMode: AnimationPlaybackMode;
  speedMode: AnimationSpeedMode;
  playSeq: number;
  thumbnails: Record<string, string>;
  getSlotOptions: (slot: GearSlotId) => readonly SlotOption[];
  getSlotSelectionIndex: (slot: GearSlotId) => number;
  onCycleSlot: (slot: GearSlotId, direction: -1 | 1) => void;
  onSkinColorChange: (hex: string) => void;
  onResetSkinColor: () => void;
  onSlotColorChange: (slot: EquipmentSlot, hex: string) => void;
  onResetSlotColor: (slot: EquipmentSlot) => void;
  onResetAllColors: () => void;
  onApplyBasePreset: () => void;
  onApplyStarterOutfitPreset: () => void;
  onApplyFullGearPreset: () => void;
  onSelectAnimation: (action: PlayerAction) => void;
  onPlaybackModeChange: (mode: AnimationPlaybackMode) => void;
  onSpeedModeChange: (mode: AnimationSpeedMode) => void;
  onReplayAnimation: () => void;
}

export function CustomizationView({
  equipment,
  weapon,
  colors,
  action,
  playbackMode,
  speedMode,
  playSeq,
  thumbnails,
  getSlotOptions,
  getSlotSelectionIndex,
  onCycleSlot,
  onSkinColorChange,
  onResetSkinColor,
  onSlotColorChange,
  onResetSlotColor,
  onResetAllColors,
  onApplyBasePreset,
  onApplyStarterOutfitPreset,
  onApplyFullGearPreset,
  onSelectAnimation,
  onPlaybackModeChange,
  onSpeedModeChange,
  onReplayAnimation,
}: CustomizationViewProps) {
  const groupedSlots: Record<GearSlotCategory, GearSlotDefinition[]> = {
    weapon: [],
    quiver: [],
    armor: [],
    clothing: [],
  };
  for (const def of GEAR_SLOT_DEFINITIONS) {
    groupedSlots[def.category].push(def);
  }

  const activeAnimLabel =
    CUSTOMIZATION_ANIMATIONS.find((opt) => opt.action === action)?.label ?? action;
  const isSkinDefault = colors.skin.toLowerCase() === DEFAULT_COLOR_HEX;

  return (
    <Stack gap={6}>
      <Flex
        direction={{ base: 'column', sm: 'row' }}
        justify="space-between"
        align={{ base: 'flex-start', sm: 'center' }}
        gap={3}
      >
        <Stack gap={1}>
          <Heading
            as="h1"
            fontFamily="var(--font-display)"
            fontSize={{ base: '2xl', md: '3xl' }}
            letterSpacing="0.06em"
            color={UI_TEXT.heading}
          >
            Character Customization
          </Heading>
          <Text fontSize="sm" color={UI_TEXT.secondary}>
            Pick a skin tone, customize each armor and outfit piece individually, and preview animations.
          </Text>
        </Stack>
        <HStack gap={2} flexWrap="wrap">
          <Button size="sm" {...SECONDARY_BUTTON_STYLES} onClick={onApplyBasePreset}>
            Base Character
          </Button>
          <Button size="sm" {...SECONDARY_BUTTON_STYLES} onClick={onApplyStarterOutfitPreset}>
            Starter Outfit
          </Button>
          <Button size="sm" {...SECONDARY_BUTTON_STYLES} onClick={onApplyFullGearPreset}>
            Full Gear
          </Button>
        </HStack>
      </Flex>

      <Grid
        templateColumns={{ base: '1fr', lg: 'minmax(0, 1.15fr) 440px' }}
        gap={6}
        alignItems="stretch"
      >
        {/* Left Column — 3D Character Preview Stage */}
        <Box
          position="relative"
          minH={{ base: '420px', lg: '680px' }}
          borderRadius="2xl"
          border="1px solid"
          borderColor={UI_BORDER.strong}
          bg="#f5e9d3"
          overflow="hidden"
          boxShadow="0 14px 36px rgba(74, 54, 32, 0.16)"
        >
          <CharacterPreviewCanvas
            equipment={equipment}
            weapon={weapon}
            colors={colors}
            action={action}
            playbackMode={playbackMode}
            speedMode={speedMode}
            playSeq={playSeq}
          />

          <HStack
            position="absolute"
            top={3}
            left={3}
            gap={2}
            flexWrap="wrap"
            pointerEvents="none"
          >
            <Badge
              {...BADGE_STYLES.neutral}
              borderWidth="1px"
              borderRadius="full"
              px={2.5}
              py={1}
              fontSize="xs"
            >
              {activeAnimLabel} · {playbackMode === 'loop' ? 'Loop' : 'Once'}
            </Badge>
            <Badge
              {...BADGE_STYLES.amber}
              borderWidth="1px"
              borderRadius="full"
              px={2.5}
              py={1}
              fontSize="xs"
            >
              Weapon: {weapon}
            </Badge>
          </HStack>

          <Flex
            position="absolute"
            bottom={3}
            left={3}
            right={3}
            justify="space-between"
            align="center"
            pointerEvents="none"
          >
            <Box
              px={3}
              py={1}
              borderRadius="full"
              bg="rgba(35, 26, 17, 0.82)"
              color="#fffaf0"
              fontSize="xs"
              fontWeight="500"
            >
              Drag to rotate · Scroll to zoom
            </Box>
          </Flex>
        </Box>

        {/* Right Column — Skin Tone (Top), Individual Slot Controls & Animations */}
        <Box
          p={5}
          borderRadius="2xl"
          border="1px solid"
          borderColor={UI_BORDER.subtle}
          bg={UI_SURFACE.panel}
          backdropFilter="blur(14px)"
          boxShadow="0 14px 36px rgba(74, 54, 32, 0.14)"
          maxH={{ lg: '680px' }}
          overflowY="auto"
        >
          <Stack gap={5}>
            {/* Top Section — Skin Tone */}
            <Stack gap={2.5} data-testid="skin-tone-section">
              <Flex justify="space-between" align="center" gap={2} flexWrap="wrap">
                <Heading
                  as="h2"
                  size="sm"
                  fontFamily="var(--font-display)"
                  letterSpacing="0.06em"
                  color={UI_TEXT.heading}
                >
                  Skin Tone
                </Heading>
                <HStack gap={1.5}>
                  <Button
                    size="xs"
                    {...SECONDARY_BUTTON_STYLES}
                    disabled={isSkinDefault}
                    aria-label="Reset Skin color"
                    onClick={onResetSkinColor}
                  >
                    Reset
                  </Button>
                  <Button size="xs" {...SECONDARY_BUTTON_STYLES} onClick={onResetAllColors}>
                    Reset All Colors
                  </Button>
                </HStack>
              </Flex>

              <HStack gap={1.5} flexWrap="wrap" align="center">
                {SKIN_COLOR_SWATCHES.map((swatch) => {
                  const isSelected =
                    colors.skin.toLowerCase() === swatch.hex.toLowerCase();
                  return (
                    <SwatchButton
                      key={swatch.hex}
                      swatch={swatch}
                      label="Skin"
                      size="26px"
                      isSelected={isSelected}
                      onClick={() => onSkinColorChange(swatch.hex)}
                    />
                  );
                })}
                <ThrottledColorInput
                  value={colors.skin}
                  ariaLabel="Custom Skin color"
                  size="26px"
                  onCommit={onSkinColorChange}
                />
                <Text fontSize="2xs" fontFamily="monospace" color={UI_TEXT.muted} ml={1}>
                  {colors.skin}
                </Text>
              </HStack>
            </Stack>

            <Separator borderColor={UI_BORDER.subtle} />

            {/* Middle Section — Equipment Slots with Individual Color Controls */}
            <Stack gap={3}>
              <Heading
                as="h2"
                size="sm"
                fontFamily="var(--font-display)"
                letterSpacing="0.06em"
                color={UI_TEXT.heading}
              >
                Equipment Slots
              </Heading>

              <SlotCyclerGroup
                title="Weapon"
                definitions={groupedSlots.weapon}
                weapon={weapon}
                equipment={equipment}
                colors={colors}
                thumbnails={thumbnails}
                getSlotOptions={getSlotOptions}
                getSlotSelectionIndex={getSlotSelectionIndex}
                onCycleSlot={onCycleSlot}
                onSlotColorChange={onSlotColorChange}
                onResetSlotColor={onResetSlotColor}
              />

              <SlotCyclerGroup
                title="Quiver"
                definitions={groupedSlots.quiver}
                weapon={weapon}
                equipment={equipment}
                colors={colors}
                thumbnails={thumbnails}
                getSlotOptions={getSlotOptions}
                getSlotSelectionIndex={getSlotSelectionIndex}
                onCycleSlot={onCycleSlot}
                onSlotColorChange={onSlotColorChange}
                onResetSlotColor={onResetSlotColor}
              />

              <SlotCyclerGroup
                title="Armor"
                definitions={groupedSlots.armor}
                weapon={weapon}
                equipment={equipment}
                colors={colors}
                thumbnails={thumbnails}
                getSlotOptions={getSlotOptions}
                getSlotSelectionIndex={getSlotSelectionIndex}
                onCycleSlot={onCycleSlot}
                onSlotColorChange={onSlotColorChange}
                onResetSlotColor={onResetSlotColor}
              />

              <SlotCyclerGroup
                title="Base Outfit"
                definitions={groupedSlots.clothing}
                weapon={weapon}
                equipment={equipment}
                colors={colors}
                thumbnails={thumbnails}
                getSlotOptions={getSlotOptions}
                getSlotSelectionIndex={getSlotSelectionIndex}
                onCycleSlot={onCycleSlot}
                onSlotColorChange={onSlotColorChange}
                onResetSlotColor={onResetSlotColor}
              />
            </Stack>

            <Separator borderColor={UI_BORDER.subtle} />

            {/* Bottom Section — Animations */}
            <Stack gap={3}>
              <Flex justify="space-between" align="center" gap={2} flexWrap="wrap">
                <Heading
                  as="h2"
                  size="sm"
                  fontFamily="var(--font-display)"
                  letterSpacing="0.06em"
                  color={UI_TEXT.heading}
                >
                  Animations
                </Heading>
                <Button size="xs" {...SECONDARY_BUTTON_STYLES} onClick={onReplayAnimation}>
                  Replay
                </Button>
              </Flex>

              <Flex justify="space-between" align="center" gap={2} flexWrap="wrap">
                <HStack gap={1.5}>
                  <Button
                    size="xs"
                    {...(playbackMode === 'loop'
                      ? PRIMARY_BUTTON_STYLES
                      : SECONDARY_BUTTON_STYLES)}
                    onClick={() => onPlaybackModeChange('loop')}
                  >
                    Loop
                  </Button>
                  <Button
                    size="xs"
                    {...(playbackMode === 'once'
                      ? PRIMARY_BUTTON_STYLES
                      : SECONDARY_BUTTON_STYLES)}
                    onClick={() => onPlaybackModeChange('once')}
                  >
                    Once
                  </Button>
                </HStack>

                <HStack gap={1.5}>
                  {SPEED_OPTIONS.map((opt) => (
                    <Button
                      key={opt.id}
                      size="xs"
                      {...(speedMode === opt.id
                        ? PRIMARY_BUTTON_STYLES
                        : SECONDARY_BUTTON_STYLES)}
                      onClick={() => onSpeedModeChange(opt.id)}
                    >
                      {opt.label}
                    </Button>
                  ))}
                </HStack>
              </Flex>

              <Grid templateColumns="repeat(2, 1fr)" gap={2}>
                {CUSTOMIZATION_ANIMATIONS.map((anim) => {
                  const isActive = anim.action === action;
                  return (
                    <Button
                      key={anim.action}
                      size="sm"
                      {...(isActive ? PRIMARY_BUTTON_STYLES : SECONDARY_BUTTON_STYLES)}
                      onClick={() => onSelectAnimation(anim.action)}
                    >
                      {anim.label}
                    </Button>
                  );
                })}
              </Grid>
            </Stack>
          </Stack>
        </Box>
      </Grid>
    </Stack>
  );
}

interface SlotCyclerGroupProps {
  title: string;
  definitions: GearSlotDefinition[];
  weapon: WeaponType;
  equipment: EquipmentLoadout;
  colors: CharacterColorScheme;
  thumbnails: Record<string, string>;
  getSlotOptions: (slot: GearSlotId) => readonly SlotOption[];
  getSlotSelectionIndex: (slot: GearSlotId) => number;
  onCycleSlot: (slot: GearSlotId, direction: -1 | 1) => void;
  onSlotColorChange: (slot: EquipmentSlot, hex: string) => void;
  onResetSlotColor: (slot: EquipmentSlot) => void;
}

function SlotCyclerGroup({
  title,
  definitions,
  weapon,
  equipment,
  colors,
  thumbnails,
  getSlotOptions,
  getSlotSelectionIndex,
  onCycleSlot,
  onSlotColorChange,
  onResetSlotColor,
}: SlotCyclerGroupProps) {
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
      <Stack gap={2}>
        {definitions.map((def) => {
          const options = getSlotOptions(def.id);
          const selectedIdx = getSlotSelectionIndex(def.id);
          const selected = options[selectedIdx] ?? options[0];
          const isWeapon = def.id === 'weapon';
          const isEquipped = isWeapon
            ? weapon !== 'unarmed'
            : Boolean(equipment[def.id as EquipmentSlot]);
          const iconKey: ItemIconKey = isWeapon ? weapon : (def.id as EquipmentSlot);
          const equipSlot = isWeapon ? null : (def.id as EquipmentSlot);
          const slotColor = equipSlot ? (colors.slots[equipSlot] ?? DEFAULT_COLOR_HEX) : DEFAULT_COLOR_HEX;
          const isDefaultColor = slotColor.toLowerCase() === DEFAULT_COLOR_HEX;
          const swatches =
            def.category === 'armor' ? ARMOR_COLOR_SWATCHES : CLOTHING_COLOR_SWATCHES;

          return (
            <Box
              key={def.id}
              px={2.5}
              py={2}
              borderRadius="lg"
              border="1px solid"
              borderColor={isEquipped ? UI_BORDER.strong : UI_BORDER.subtle}
              bg={isEquipped ? UI_SURFACE.slotEquipped : UI_SURFACE.slotEmpty}
              data-testid={`custom-slot-${def.id}`}
            >
              <Flex align="center" justify="space-between" gap={2.5}>
                <HStack gap={2.5} minW={0} flex={1}>
                  <Flex
                    w="38px"
                    h="38px"
                    borderRadius="md"
                    bg={isEquipped ? UI_SURFACE.thumbnailWell : UI_SURFACE.thumbnailWellEmpty}
                    border="1px solid"
                    borderColor={
                      isEquipped ? 'rgba(92, 68, 42, 0.35)' : 'rgba(92, 68, 42, 0.24)'
                    }
                    align="center"
                    justify="center"
                    flexShrink={0}
                  >
                    <ItemSlotIcon
                      iconKey={iconKey}
                      color={isEquipped ? '#231a11' : '#52402d'}
                      size={30}
                      thumbnailUrl={thumbnails[iconKey]}
                      label={selected.label}
                      dimmed={!isEquipped}
                    />
                  </Flex>
                  <Stack gap={0} minW={0}>
                    <Text
                      fontSize="2xs"
                      fontWeight="600"
                      textTransform="uppercase"
                      letterSpacing="0.04em"
                      color={UI_TEXT.secondary}
                      truncate
                    >
                      {def.label}
                    </Text>
                    <HStack gap={1.5}>
                      <Text
                        fontSize="xs"
                        fontWeight="700"
                        color={isEquipped ? UI_TEXT.primary : UI_TEXT.muted}
                        data-testid={`custom-slot-value-${def.id}`}
                      >
                        {selected.label}
                      </Text>
                      <Text fontSize="2xs" color={UI_TEXT.muted}>
                        ({selectedIdx + 1}/{options.length})
                      </Text>
                    </HStack>
                  </Stack>
                </HStack>

                <HStack gap={1} flexShrink={0}>
                  <Button
                    size="xs"
                    minW="28px"
                    px={1.5}
                    aria-label={`Previous ${def.label}`}
                    {...SECONDARY_BUTTON_STYLES}
                    onClick={() => onCycleSlot(def.id, -1)}
                  >
                    ‹
                  </Button>
                  <Button
                    size="xs"
                    minW="28px"
                    px={1.5}
                    aria-label={`Next ${def.label}`}
                    {...SECONDARY_BUTTON_STYLES}
                    onClick={() => onCycleSlot(def.id, 1)}
                  >
                    ›
                  </Button>
                </HStack>
              </Flex>

              {equipSlot && (
                <Flex
                  mt={2}
                  pt={2}
                  borderTop="1px solid"
                  borderColor="rgba(92, 68, 42, 0.16)"
                  align="center"
                  justify="space-between"
                  gap={2}
                  flexWrap="wrap"
                >
                  <HStack gap={1} align="center" flexWrap="wrap">
                    {swatches.map((swatch) => {
                      const isSelected =
                        slotColor.toLowerCase() === swatch.hex.toLowerCase();
                      return (
                        <SwatchButton
                          key={swatch.hex}
                          swatch={swatch}
                          label={def.label}
                          size="20px"
                          isSelected={isSelected}
                          onClick={() => onSlotColorChange(equipSlot, swatch.hex)}
                        />
                      );
                    })}
                    <ThrottledColorInput
                      value={slotColor}
                      ariaLabel={`Custom ${def.label} color`}
                      size="22px"
                      onCommit={(hex) => onSlotColorChange(equipSlot, hex)}
                    />
                  </HStack>

                  <Button
                    size="2xs"
                    px={2}
                    h="20px"
                    {...SECONDARY_BUTTON_STYLES}
                    disabled={isDefaultColor}
                    aria-label={`Reset ${def.label} color`}
                    onClick={() => onResetSlotColor(equipSlot)}
                  >
                    Reset
                  </Button>
                </Flex>
              )}
            </Box>
          );
        })}
      </Stack>
    </Box>
  );
}

interface SwatchButtonProps {
  swatch: ColorSwatchOption;
  label: string;
  size: string;
  isSelected: boolean;
  onClick: () => void;
}

function SwatchButton({
  swatch,
  label,
  size,
  isSelected,
  onClick,
}: SwatchButtonProps) {
  return (
    <Button
      type="button"
      size="2xs"
      w={size}
      h={size}
      minW={size}
      p={0}
      borderRadius="full"
      bg={swatch.hex}
      border="2px solid"
      borderColor={isSelected ? '#2f5d3a' : 'rgba(74, 54, 32, 0.38)'}
      boxShadow={isSelected ? '0 0 0 1px #fffaf0, 0 0 0 2.5px #2f5d3a' : 'none'}
      aria-label={`${label} color ${swatch.label}`}
      title={`${label}: ${swatch.label}`}
      onClick={onClick}
      _hover={{ transform: 'scale(1.08)' }}
    />
  );
}

interface ThrottledColorInputProps {
  value: string;
  ariaLabel: string;
  size: string;
  onCommit: (hex: string) => void;
}

/**
 * Throttles rapid drags from the native color picker slider so parent React state
 * and 3D preview updates stay responsive without flooding re-renders.
 */
function ThrottledColorInput({
  value,
  ariaLabel,
  size,
  onCommit,
}: ThrottledColorInputProps) {
  const [draft, setDraft] = useState(value);
  const throttledCommit = useThrottledCallback(onCommit, COLOR_THROTTLE_MS);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const handleChange = (nextHex: string): void => {
    setDraft(nextHex);
    throttledCommit(nextHex);
  };

  return (
    <input
      type="color"
      aria-label={ariaLabel}
      title={ariaLabel}
      value={draft}
      onChange={(event) => handleChange(event.target.value)}
      style={{
        width: size,
        height: size,
        padding: 0,
        border: '1px solid rgba(74, 54, 32, 0.4)',
        borderRadius: '6px',
        background: 'transparent',
        cursor: 'pointer',
      }}
    />
  );
}
