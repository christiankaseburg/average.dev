import { Box, Flex, Stack, Text } from '@chakra-ui/react';
import {
  MINIGAME_REGISTRY,
  getMinigameSettingDefs,
  resolveGameSetting,
  type GameSettingsValues,
  type MinigameId,
  type MinigameSettingDef,
  type SetGameSettingPayload,
} from '@average.dev/goofy-goofer-shared';
import { ChoiceGroup } from '../../../ui/ChoiceGroup';
import { GameIcon } from '../../../ui/GameIcon';

export interface GameSettingsPanelProps {
  /** Active minigame id(s): single selected game, or checked tournament games. */
  minigameIds: readonly MinigameId[];
  gameSettings: Readonly<GameSettingsValues>;
  isLeader: boolean;
  onChange: (payload: SetGameSettingPayload) => void;
  /** Show each game's icon + name header (used in Tournament mode when multiple games can be active). */
  showGameHeaders?: boolean;
}

interface ConfigurableEntry {
  minigameId: MinigameId;
  defs: readonly MinigameSettingDef[];
}

/**
 * Schema-driven per-game settings block rendered directly below the selected game in the lobby.
 * Automatically picks up any game added to `MINIGAME_SETTINGS_REGISTRY` in the shared package.
 */
export function GameSettingsPanel({
  minigameIds,
  gameSettings,
  isLeader,
  onChange,
  showGameHeaders = false,
}: GameSettingsPanelProps) {
  const entries: ConfigurableEntry[] = [];
  for (const minigameId of minigameIds) {
    const defs = getMinigameSettingDefs(minigameId);
    if (defs.length > 0) entries.push({ minigameId, defs });
  }
  if (entries.length === 0) return null;

  return (
    <Box
      mt="2.5"
      p={{ base: '2.5', md: '3' }}
      borderRadius="2xl"
      bg="snow.100"
      borderWidth="1.5px"
      borderColor="snow.300"
      data-testid="game-settings-panel"
    >
      <Flex align="center" gap="1.5" mb="2" color="pine.700">
        <GameIcon name="settings" size={14} />
        <Text fontSize="xs" fontWeight="700" textTransform="uppercase" letterSpacing="0.04em">
          Game settings
        </Text>
      </Flex>

      <Stack gap="3">
        {entries.map(({ minigameId, defs }) => {
          const game = MINIGAME_REGISTRY[minigameId];
          return (
            <Stack key={minigameId} gap="2">
              {showGameHeaders ? (
                <Flex align="center" gap="1.5" color="pine.800">
                  <GameIcon name={game.iconKey} size={16} />
                  <Text fontSize="xs" fontWeight="700">
                    {game.name}
                  </Text>
                </Flex>
              ) : null}
              {defs.map((def) => {
                const activeValue = resolveGameSetting(gameSettings, minigameId, def.key);
                const activeOption = def.options.find((opt) => opt.value === activeValue);
                return (
                  <ChoiceGroup
                    key={def.key}
                    label={def.label}
                    value={activeValue}
                    options={def.options}
                    selectedPalette="pine"
                    disabled={!isLeader}
                    selectedHint={activeOption?.hint}
                    onChange={(value) => onChange({ minigameId, key: def.key, value })}
                  />
                );
              })}
            </Stack>
          );
        })}
      </Stack>
    </Box>
  );
}
