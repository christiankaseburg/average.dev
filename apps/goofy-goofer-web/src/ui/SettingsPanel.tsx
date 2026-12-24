import { Box, Field, Flex, Input, Stack, Text, chakra } from '@chakra-ui/react';
import { MAX_NAME_LENGTH } from '@average.dev/goofy-goofer-shared';
import { getSeasonTheme, resolveActiveSeason, type SeasonSetting } from '../season/season';
import type { QualitySetting, Settings, TouchSetting } from '../settings/settingsStore';
import { ChoiceGroup, type ChoiceOption } from './ChoiceGroup';

export interface SettingsPanelProps {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  /** Hide the name field (e.g. inside the in-game pause menu). */
  showName?: boolean;
}

const QUALITY_OPTIONS: readonly ChoiceOption<QualitySetting>[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'low', label: 'Low' },
  { value: 'high', label: 'High' },
];

const TOUCH_OPTIONS: readonly ChoiceOption<TouchSetting>[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
];

const SEASON_OPTIONS: readonly ChoiceOption<SeasonSetting>[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'winter', label: 'Winter' },
  { value: 'spring', label: 'Spring' },
  { value: 'summer', label: 'Summer' },
  { value: 'fall', label: 'Fall' },
];

interface VolumeSliderProps {
  label: string;
  value: number;
  accentColor: string;
  onChange: (value: number) => void;
}

function VolumeSlider({ label, value, accentColor, onChange }: VolumeSliderProps) {
  const percent = Math.round(value * 100);
  return (
    <Box>
      <Flex justify="space-between" mb="1">
        <Text fontWeight="600" color="pine.800">
          {label}
        </Text>
        <Text color="text.muted" aria-hidden="true">
          {percent}%
        </Text>
      </Flex>
      <chakra.input
        type="range"
        min={0}
        max={100}
        step={5}
        value={percent}
        aria-label={label}
        onChange={(event) => onChange(Number(event.target.value) / 100)}
        w="full"
        h="10"
        accentColor={accentColor}
        cursor="pointer"
      />
    </Box>
  );
}

/** Presentational settings form, backed by whoever owns the `Settings` value. */
export function SettingsPanel({ settings, onChange, showName = true }: SettingsPanelProps) {
  const activeSeason = resolveActiveSeason(settings.seasonPreview);
  const theme = getSeasonTheme(activeSeason);
  const selectedPalette = theme.modal.buttonPalette;

  return (
    <Stack gap="5">
      {showName ? (
        <Field.Root>
          <Field.Label fontWeight="600" color="pine.800">
            Player name
          </Field.Label>
          <Input
            value={settings.playerName}
            maxLength={MAX_NAME_LENGTH}
            placeholder="Your name"
            size="lg"
            borderRadius="full"
            bg="white"
            onChange={(event) => onChange({ playerName: event.target.value })}
          />
          <Field.HelperText>Up to {MAX_NAME_LENGTH} characters.</Field.HelperText>
        </Field.Root>
      ) : null}
      <VolumeSlider
        label="Sound effects"
        value={settings.sfxVolume}
        accentColor={theme.accentColor}
        onChange={(sfxVolume) => onChange({ sfxVolume })}
      />
      <VolumeSlider
        label="Music"
        value={settings.musicVolume}
        accentColor={theme.accentColor}
        onChange={(musicVolume) => onChange({ musicVolume })}
      />
      <ChoiceGroup
        label="Graphics quality"
        value={settings.quality}
        options={QUALITY_OPTIONS}
        selectedPalette={selectedPalette}
        onChange={(quality) => onChange({ quality })}
      />
      <ChoiceGroup
        label="Touch controls"
        value={settings.touchControls}
        options={TOUCH_OPTIONS}
        selectedPalette={selectedPalette}
        onChange={(touchControls) => onChange({ touchControls })}
      />
      <ChoiceGroup
        label="Season theme"
        value={settings.seasonPreview}
        options={SEASON_OPTIONS}
        selectedPalette={selectedPalette}
        onChange={(seasonPreview) => onChange({ seasonPreview })}
      />
    </Stack>
  );
}
