import { Box, Heading, Stack, Text, chakra } from '@chakra-ui/react';
import {
  MINIGAME_REGISTRY,
  MINIGAME_IDS,
  type MinigameId,
  type SetModePayload,
} from '@average.dev/christmas-party-shared';
import { GlassCard } from '../../../ui/GlassCard';

export interface ModePickerProps {
  modeKind: 'tournament' | 'single';
  singleMinigameId: string;
  isLeader: boolean;
  onSelect: (mode: SetModePayload) => void;
}

const CardButton = chakra('button');

interface ModeCardProps {
  icon: string;
  title: string;
  blurb: string;
  selected: boolean;
  interactive: boolean;
  onClick: () => void;
}

function ModeCard({ icon, title, blurb, selected, interactive, onClick }: ModeCardProps) {
  return (
    <CardButton
      type="button"
      aria-pressed={selected}
      aria-disabled={!interactive}
      onClick={() => {
        if (interactive) onClick();
      }}
      display="flex"
      alignItems="center"
      gap="4"
      textAlign="left"
      w="full"
      p="4"
      minH="44px"
      borderRadius="2xl"
      borderWidth="3px"
      bg={selected ? 'pine.50' : 'white'}
      borderColor={selected ? 'pine.500' : 'snow.300'}
      boxShadow={selected ? '0 0 0 4px rgba(46,139,87,0.25)' : 'sm'}
      cursor={interactive ? 'pointer' : 'default'}
      transitionProperty="transform, box-shadow"
      transitionDuration="0.15s"
      _hover={interactive && !selected ? { transform: 'translateY(-2px)' } : undefined}
      _focusVisible={{ outline: '3px solid', outlineColor: 'gold.500', outlineOffset: '2px' }}
    >
      <Box fontSize="3xl" aria-hidden="true">
        {icon}
      </Box>
      <Box flex="1">
        <Text fontWeight="700" fontSize="lg" color="pine.900">
          {title}
        </Text>
        <Text fontSize="sm" color="text.muted">
          {blurb}
        </Text>
      </Box>
      {selected ? (
        <Box color="pine.600" fontSize="xl" aria-hidden="true">
          ✔
        </Box>
      ) : null}
    </CardButton>
  );
}

export function ModePicker({ modeKind, singleMinigameId, isLeader, onSelect }: ModePickerProps) {
  return (
    <GlassCard as="section" aria-label="Choose the game mode">
      <Heading size="xl" color="pine.800" mb="4">
        What shall we play?
      </Heading>
      <Stack gap="3">
        <ModeCard
          icon="🏆"
          title="Tournament"
          blurb="Play every minigame. The most points wins!"
          selected={modeKind === 'tournament'}
          interactive={isLeader}
          onClick={() => onSelect({ kind: 'tournament' })}
        />
        {MINIGAME_IDS.map((id: MinigameId) => {
          const game = MINIGAME_REGISTRY[id];
          return (
            <ModeCard
              key={id}
              icon={game.icon}
              title={game.name}
              blurb={game.blurb}
              selected={modeKind === 'single' && singleMinigameId === id}
              interactive={isLeader}
              onClick={() => onSelect({ kind: 'single', minigameId: id })}
            />
          );
        })}
      </Stack>
      {isLeader ? null : (
        <Text mt="4" textAlign="center" color="text.muted" fontSize="sm">
          🔒 Only the party leader can pick the game
        </Text>
      )}
    </GlassCard>
  );
}
