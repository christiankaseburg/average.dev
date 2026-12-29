import { Badge, Box, Button, HStack, Stack, Text } from '@chakra-ui/react';
import type {
  AssetDefinition,
  CustomizableMaterialDefinition,
} from '@average.dev/palisade-shared';
import { PalisadeButton } from '../ui';

interface MaterialSlotControlProps {
  slot: CustomizableMaterialDefinition;
  value: string;
  note?: string;
  onChange: (hex: string) => void;
  onReset: () => void;
}

function MaterialSlotControl({
  slot,
  value,
  note,
  onChange,
  onReset,
}: MaterialSlotControlProps) {
  const isDefault = value.toUpperCase() === slot.defaultColor.toUpperCase();

  return (
    <Stack gap={2}>
      <HStack align="center" flexWrap="wrap" gap={2} justify="space-between">
        <HStack align="center" gap={2}>
          <Text
            color="var(--palisade-text-muted)"
            fontSize="xs"
            fontWeight="700"
            letterSpacing="0.12em"
            textTransform="uppercase"
          >
            {slot.label}
          </Text>
          {note && (
            <Badge
              bg="rgba(214, 158, 46, 0.2)"
              borderRadius="sm"
              color="var(--palisade-heading-accent)"
              fontSize="10px"
              px={1.5}
              py={0.5}
              variant="plain"
            >
              {note}
            </Badge>
          )}
        </HStack>
        <Text color="var(--palisade-text)" fontFamily="mono" fontSize="xs">
          {value.toUpperCase()}
        </Text>
      </HStack>

      <HStack flexWrap="wrap" gap={2}>
        {slot.presets.map((preset) => {
          const isSelected = value.toUpperCase() === preset.hex.toUpperCase();
          return (
            <Button
              key={preset.id}
              _hover={{ borderColor: 'stone.50', transform: 'scale(1.06)' }}
              aria-label={`${slot.label} ${preset.label}`}
              aria-pressed={isSelected}
              bg={preset.hex}
              borderColor={isSelected ? 'banner.400' : 'var(--palisade-panel-border)'}
              borderRadius="full"
              borderWidth="2px"
              boxShadow={isSelected ? '0 0 0 2px rgba(234, 179, 8, 0.35)' : 'none'}
              minH="32px"
              minW="32px"
              p={0}
              size="xs"
              title={preset.label}
              onClick={() => onChange(preset.hex)}
            />
          );
        })}
      </HStack>

      <HStack align="center" flexWrap="wrap" gap={3}>
        <Box
          alignItems="center"
          as="label"
          color="var(--palisade-text-muted)"
          cursor="pointer"
          display="inline-flex"
          fontSize="xs"
          gap={2}
        >
          <input
            aria-label={`Custom ${slot.label.toLowerCase()}`}
            style={{
              background: 'transparent',
              border: '1px solid rgba(155, 134, 98, 0.5)',
              borderRadius: '6px',
              cursor: 'pointer',
              height: '28px',
              padding: 0,
              width: '28px',
            }}
            type="color"
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
          Custom
        </Box>

        <Button
          borderColor="var(--palisade-panel-border)"
          color="var(--palisade-text)"
          disabled={isDefault}
          minH="32px"
          size="xs"
          variant="outline"
          onClick={onReset}
        >
          Reset {slot.label}
        </Button>
      </HStack>
    </Stack>
  );
}

export interface CharacterAppearanceControlsProps {
  hairOptions: readonly AssetDefinition[];
  facialHairOptions: readonly AssetDefinition[];
  customizableSlots: readonly CustomizableMaterialDefinition[];
  activeColors: Readonly<Record<string, string>>;
  hairAssetKey: string | null;
  facialHairAssetKey: string | null;
  hasSavedOverrides: boolean;
  hasLegsEquipped?: boolean;
  onSelectHair: (key: string | null) => void;
  onSelectFacialHair: (key: string | null) => void;
  onSelectMaterialColor: (materialNames: readonly string[], hex: string) => void;
  onResetAppearance: () => void;
}

/**
 * Shared Hair Style, Facial Hair, and Material Color customization controls
 * reused by both the player-facing `/character` page and Developer Studio's
 * Character Viewer.
 */
export function CharacterAppearanceControls({
  hairOptions,
  facialHairOptions,
  customizableSlots,
  activeColors,
  hairAssetKey,
  facialHairAssetKey,
  hasSavedOverrides,
  hasLegsEquipped = false,
  onSelectHair,
  onSelectFacialHair,
  onSelectMaterialColor,
  onResetAppearance,
}: CharacterAppearanceControlsProps) {
  return (
    <Stack gap={5}>
      {/* Hair & Facial Hair */}
      <Stack gap={2.5}>
        <Text
          color="var(--palisade-text-muted)"
          fontSize="xs"
          fontWeight="700"
          letterSpacing="0.12em"
          textTransform="uppercase"
        >
          Hair Style
        </Text>
        <HStack flexWrap="wrap" gap={2}>
          <PalisadeButton
            aria-pressed={hairAssetKey === null}
            minH="32px"
            size="xs"
            variant={hairAssetKey === null ? 'gold' : 'stone'}
            onClick={() => onSelectHair(null)}
          >
            Bald
          </PalisadeButton>
          {hairOptions.map((item) => {
            const isSelected = hairAssetKey === item.key;
            return (
              <PalisadeButton
                key={item.key}
                aria-pressed={isSelected}
                minH="32px"
                size="xs"
                variant={isSelected ? 'gold' : 'stone'}
                onClick={() => onSelectHair(item.key)}
              >
                {item.label}
              </PalisadeButton>
            );
          })}
        </HStack>

        <Text
          color="var(--palisade-text-muted)"
          fontSize="xs"
          fontWeight="700"
          letterSpacing="0.12em"
          mt={1}
          textTransform="uppercase"
        >
          Facial Hair
        </Text>
        <HStack flexWrap="wrap" gap={2}>
          <PalisadeButton
            aria-pressed={facialHairAssetKey === null}
            minH="32px"
            size="xs"
            variant={facialHairAssetKey === null ? 'gold' : 'stone'}
            onClick={() => onSelectFacialHair(null)}
          >
            None
          </PalisadeButton>
          {facialHairOptions.map((item) => {
            const isSelected = facialHairAssetKey === item.key;
            return (
              <PalisadeButton
                key={item.key}
                aria-pressed={isSelected}
                minH="32px"
                size="xs"
                variant={isSelected ? 'gold' : 'stone'}
                onClick={() => onSelectFacialHair(item.key)}
              >
                {item.label}
              </PalisadeButton>
            );
          })}
        </HStack>
      </Stack>

      {/* Material Colors (Skin, Subligaculum, Hair) */}
      <Stack gap={4}>
        {customizableSlots.map((slot) => {
          const currentHex =
            activeColors[slot.materialNames[0]] ?? slot.defaultColor;
          const note =
            slot.slotId === 'subligaculum' && hasLegsEquipped
              ? 'Hidden by Legs'
              : slot.slotId === 'hair'
                ? 'Syncs Hair + Moustache'
                : undefined;
          return (
            <MaterialSlotControl
              key={slot.slotId}
              note={note}
              slot={slot}
              value={currentHex}
              onChange={(hex) => onSelectMaterialColor(slot.materialNames, hex)}
              onReset={() =>
                onSelectMaterialColor(slot.materialNames, slot.defaultColor)
              }
            />
          );
        })}

        <HStack align="center" flexWrap="wrap" gap={2} justify="space-between">
          <Text color="var(--palisade-text-muted)" fontSize="xs">
            Appearance preferences save automatically.
          </Text>
          <PalisadeButton
            disabled={!hasSavedOverrides}
            minH="32px"
            size="xs"
            variant="stone"
            onClick={onResetAppearance}
          >
            Reset Appearance
          </PalisadeButton>
        </HStack>
      </Stack>
    </Stack>
  );
}