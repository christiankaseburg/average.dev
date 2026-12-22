import { Box, Field, Flex, Input, Stack, Text, chakra } from '@chakra-ui/react';
import { MAX_NAME_LENGTH } from '@average.dev/christmas-party-shared';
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

interface VolumeSliderProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
}

function VolumeSlider({ label, value, onChange }: VolumeSliderProps) {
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
        accentColor="var(--chakra-colors-cranberry-500)"
        cursor="pointer"
      />
    </Box>
  );
}

/** Presentational settings form, backed by whoever owns the `Settings` value. */
export function SettingsPanel({ settings, onChange, showName = true }: SettingsPanelProps) {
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
        onChange={(sfxVolume) => onChange({ sfxVolume })}
      />
      <VolumeSlider
        label="Music"
        value={settings.musicVolume}
        onChange={(musicVolume) => onChange({ musicVolume })}
      />
      <ChoiceGroup
        label="Graphics quality"
        value={settings.quality}
        options={QUALITY_OPTIONS}
        onChange={(quality) => onChange({ quality })}
      />
      <ChoiceGroup
        label="Touch controls"
        value={settings.touchControls}
        options={TOUCH_OPTIONS}
        onChange={(touchControls) => onChange({ touchControls })}
      />
    </Stack>
  );
}
