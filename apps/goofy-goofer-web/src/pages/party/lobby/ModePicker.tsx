import { Badge, Box, Button, Flex, Stack, Text, chakra } from '@chakra-ui/react';
import {
  MINIGAME_IDS,
  MINIGAME_REGISTRY,
  isMinigameId,
  type GameSettingsValues,
  type MinigameId,
  type SetGameSettingPayload,
  type SetModePayload,
} from '@average.dev/goofy-goofer-shared';
import { useState } from 'react';
import { GameIcon } from '../../../ui/GameIcon';
import { SectionCard, SelectableTile } from '../../../ui/LobbyPrimitives';
import { GameSettingsPanel } from './GameSettingsPanel';

export interface ModePickerProps {
  modeKind: 'tournament' | 'single';
  singleMinigameId: string;
  tournamentMinigameIds?: readonly MinigameId[];
  gameSettings?: GameSettingsValues;
  isLeader: boolean;
  onSelect: (mode: SetModePayload) => void;
  onSetGameSetting?: (payload: SetGameSettingPayload) => void;
}

const ModeTabButton = chakra('button');
const DropdownTrigger = chakra('button');

/**
 * Game picker split into **Tournament** and **Single Game** tabs with an inline dropdown on
 * the selected game(s) — clicking the selected game box expands to show the other options.
 */
export function ModePicker({
  modeKind,
  singleMinigameId,
  tournamentMinigameIds = MINIGAME_IDS,
  gameSettings = {},
  isLeader,
  onSelect,
  onSetGameSetting,
}: ModePickerProps) {
  const [expanded, setExpanded] = useState(false);

  const isTournament = modeKind === 'tournament';
  const selectedSet = new Set<MinigameId>(
    tournamentMinigameIds.length > 0 ? tournamentMinigameIds : MINIGAME_IDS,
  );
  const currentTournamentIds = MINIGAME_IDS.filter((id) => selectedSet.has(id));
  const fallbackSingleId: MinigameId = isMinigameId(singleMinigameId) ? singleMinigameId : MINIGAME_IDS[0];
  const selectedSingleGame = MINIGAME_REGISTRY[fallbackSingleId];

  const toggleTournamentGame = (id: MinigameId): void => {
    if (!isLeader) return;
    const next = new Set(selectedSet);
    if (next.has(id)) {
      if (next.size <= 1) return; // At least one game must stay in the tournament.
      next.delete(id);
    } else {
      next.add(id);
    }
    onSelect({ kind: 'tournament', minigameIds: MINIGAME_IDS.filter((gameId) => next.has(gameId)) });
  };

  const switchToTournament = (): void => {
    if (!isLeader || isTournament) return;
    onSelect({ kind: 'tournament', minigameIds: currentTournamentIds });
  };

  const switchToSingle = (): void => {
    if (!isLeader || !isTournament) return;
    onSelect({ kind: 'single', minigameId: fallbackSingleId });
  };

  const handleSelectSingle = (id: MinigameId): void => {
    onSelect({ kind: 'single', minigameId: id });
    setExpanded(false);
  };

  return (
    <SectionCard
      as="section"
      title="What shall we play?"
      aria-label="Choose the game mode"
      p={{ base: '3.5', md: '4' }}
    >
      {/* Split Tournament / Single Game pill tabs */}
      <Flex
        role="tablist"
        aria-label="Game mode"
        bg="snow.100"
        borderRadius="full"
        p="1"
        gap="1"
        mb="2.5"
        borderWidth="1.5px"
        borderColor="snow.300"
      >
        <ModeTabButton
          type="button"
          role="tab"
          aria-selected={isTournament}
          aria-disabled={!isLeader}
          onClick={switchToTournament}
          flex="1"
          display="inline-flex"
          alignItems="center"
          justifyContent="center"
          gap="1.5"
          py="2"
          px="3"
          minH="40px"
          borderRadius="full"
          fontSize="sm"
          fontWeight="700"
          cursor={isLeader ? 'pointer' : 'default'}
          bg={isTournament ? 'white' : 'transparent'}
          color={isTournament ? 'pine.800' : 'text.muted'}
          boxShadow={isTournament ? '0 4px 12px -4px rgba(24, 67, 94, 0.25)' : 'none'}
          transitionProperty="background-color, color, box-shadow"
          transitionDuration="0.15s"
          _focusVisible={{ outline: '3px solid', outlineColor: 'gold.500', outlineOffset: '1px' }}
        >
          <GameIcon name="trophy" size={18} />
          Tournament
          <Badge colorPalette="gold" variant="subtle" borderRadius="full" fontSize="10px" px="1.5">
            {selectedSet.size}/{MINIGAME_IDS.length}
          </Badge>
        </ModeTabButton>

        <ModeTabButton
          type="button"
          role="tab"
          aria-selected={!isTournament}
          aria-disabled={!isLeader}
          onClick={switchToSingle}
          flex="1"
          display="inline-flex"
          alignItems="center"
          justifyContent="center"
          gap="1.5"
          py="2"
          px="3"
          minH="40px"
          borderRadius="full"
          fontSize="sm"
          fontWeight="700"
          cursor={isLeader ? 'pointer' : 'default'}
          bg={!isTournament ? 'white' : 'transparent'}
          color={!isTournament ? 'ice.800' : 'text.muted'}
          boxShadow={!isTournament ? '0 4px 12px -4px rgba(24, 67, 94, 0.25)' : 'none'}
          transitionProperty="background-color, color, box-shadow"
          transitionDuration="0.15s"
          _focusVisible={{ outline: '3px solid', outlineColor: 'gold.500', outlineOffset: '1px' }}
        >
          <GameIcon name="star" size={18} />
          Single Game
        </ModeTabButton>
      </Flex>

      {/* Selected game(s) dropdown trigger — clicking expands/collapses the full list below */}
      <DropdownTrigger
        type="button"
        aria-expanded={expanded}
        data-testid="mode-picker-dropdown"
        onClick={() => setExpanded((prev) => !prev)}
        display="flex"
        alignItems="center"
        gap="3"
        w="full"
        p="3"
        textAlign="left"
        borderRadius="2xl"
        borderWidth="2.5px"
        bg={isTournament ? '#EFFAF3' : '#EEF8FF'}
        borderColor={
          expanded
            ? isTournament
              ? 'pine.500'
              : 'ice.500'
            : isTournament
              ? 'pine.200'
              : 'ice.200'
        }
        boxShadow={expanded ? '0 0 0 3px rgba(59,165,222,0.14)' : 'sm'}
        cursor="pointer"
        transitionProperty="background-color, border-color, box-shadow"
        transitionDuration="0.15s"
        _hover={{ borderColor: isTournament ? 'pine.400' : 'ice.400' }}
        _focusVisible={{ outline: '3px solid', outlineColor: 'gold.500', outlineOffset: '2px' }}
      >
        {isTournament ? (
          <Flex gap="1.5" wrap="wrap" flex="1" minW="0" align="center">
            {currentTournamentIds.map((id) => {
              const game = MINIGAME_REGISTRY[id];
              return (
                <Flex
                  key={id}
                  align="center"
                  gap="1.5"
                  px="2.5"
                  py="1"
                  borderRadius="full"
                  bg="white"
                  borderWidth="1.5px"
                  borderColor="pine.200"
                  fontSize="xs"
                  fontWeight="700"
                  color="pine.800"
                >
                  <GameIcon name={game.iconKey} size={14} />
                  {game.name}
                </Flex>
              );
            })}
          </Flex>
        ) : (
          <>
            <GameIcon name={selectedSingleGame.iconKey} size={32} />
            <Box flex="1" minW="0">
              <Text fontWeight="700" fontSize="md" color="pine.900" truncate>
                {selectedSingleGame.name}
              </Text>
              <Text fontSize="xs" color="text.muted" lineClamp={1}>
                {selectedSingleGame.blurb}
              </Text>
            </Box>
          </>
        )}
        <Flex
          w="32px"
          h="32px"
          borderRadius="full"
          bg="rgba(255,255,255,0.85)"
          align="center"
          justify="center"
          color={isTournament ? 'pine.700' : 'ice.700'}
          flexShrink={0}
        >
          <GameIcon name={expanded ? 'chevron_up' : 'chevron_down'} size={18} />
        </Flex>
      </DropdownTrigger>

      {/* Expandable dropdown panel */}
      {expanded ? (
        <Box mt="2.5">
          {isTournament ? (
            <Flex align="center" justify="space-between" gap="2" mb="2">
              <Text fontSize="xs" fontWeight="600" color="text.muted">
                {selectedSet.size} selected for this tournament
              </Text>
              {isLeader && selectedSet.size < MINIGAME_IDS.length ? (
                <Button
                  size="xs"
                  variant="ghost"
                  colorPalette="pine"
                  minH="28px"
                  px="2.5"
                  onClick={() => onSelect({ kind: 'tournament', minigameIds: [...MINIGAME_IDS] })}
                >
                  Select all
                </Button>
              ) : null}
            </Flex>
          ) : null}

          <Stack
            maxH="260px"
            overflowY="auto"
            gap="2"
            pr="1"
            data-testid={isTournament ? 'tournament-game-checklist' : 'single-game-list'}
          >
            {isTournament
              ? MINIGAME_IDS.map((id) => {
                  const game = MINIGAME_REGISTRY[id];
                  const checked = selectedSet.has(id);
                  const lockedLast = checked && selectedSet.size <= 1;
                  return (
                    <ModeTabButton
                      key={id}
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      aria-disabled={!isLeader || lockedLast}
                      disabled={!isLeader || lockedLast}
                      onClick={() => toggleTournamentGame(id)}
                      display="flex"
                      alignItems="center"
                      gap="3"
                      textAlign="left"
                      w="full"
                      p="2.5"
                      borderRadius="2xl"
                      borderWidth="2px"
                      bg={checked ? '#EFFAF3' : 'white'}
                      borderColor={checked ? 'pine.500' : 'snow.300'}
                      boxShadow={checked ? '0 0 0 2px rgba(46,139,87,0.14)' : 'sm'}
                      cursor={!isLeader || lockedLast ? 'default' : 'pointer'}
                      opacity={lockedLast && isLeader ? 0.88 : 1}
                      transitionProperty="transform, background-color, border-color"
                      transitionDuration="0.12s"
                      _hover={isLeader && !lockedLast ? { transform: 'translateY(-1px)' } : undefined}
                      _focusVisible={{ outline: '3px solid', outlineColor: 'gold.500', outlineOffset: '2px' }}
                    >
                      <GameIcon name={game.iconKey} size={28} />
                      <Box flex="1" minW="0">
                        <Text fontWeight="700" fontSize="sm" color="pine.900">
                          {game.name}
                        </Text>
                        <Text fontSize="xs" color="text.muted" lineClamp={1}>
                          {game.blurb}
                        </Text>
                      </Box>
                      {checked ? (
                        <GameIcon name="check" size={20} />
                      ) : (
                        <Box
                          w="20px"
                          h="20px"
                          borderRadius="full"
                          borderWidth="2px"
                          borderColor="snow.400"
                          flexShrink={0}
                        />
                      )}
                    </ModeTabButton>
                  );
                })
              : MINIGAME_IDS.map((id) => {
                  const game = MINIGAME_REGISTRY[id];
                  const selected = singleMinigameId === id;
                  return (
                    <SelectableTile
                      key={id}
                      selected={selected}
                      accent="ice"
                      interactive={isLeader}
                      onClick={() => handleSelectSingle(id)}
                    >
                      <GameIcon name={game.iconKey} size={28} />
                      <Box flex="1" minW="0">
                        <Text fontWeight="700" fontSize="sm" color="pine.900">
                          {game.name}
                        </Text>
                        <Text fontSize="xs" color="text.muted" lineClamp={1}>
                          {game.blurb}
                        </Text>
                      </Box>
                      {selected ? <GameIcon name="check" size={20} /> : null}
                    </SelectableTile>
                  );
                })}
          </Stack>
        </Box>
      ) : null}

      <GameSettingsPanel
        minigameIds={isTournament ? currentTournamentIds : [fallbackSingleId]}
        gameSettings={gameSettings}
        isLeader={isLeader}
        showGameHeaders={isTournament}
        onChange={(payload) => onSetGameSetting?.(payload)}
      />

      {isLeader ? null : (
        <Flex mt="2.5" align="center" justify="center" gap="1.5" color="text.muted" fontSize="xs">
          <GameIcon name="lock" size={14} />
          <Text>Only the party leader can pick the game</Text>
        </Flex>
      )}
    </SectionCard>
  );
}
