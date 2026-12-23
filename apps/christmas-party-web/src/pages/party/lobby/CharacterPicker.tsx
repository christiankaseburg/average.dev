import { Box, Heading, SimpleGrid, Text, chakra } from '@chakra-ui/react';
import { CHARACTER_IDS, CHARACTER_REGISTRY, type CharacterId } from '@average.dev/christmas-party-shared';
import type { PlayerView } from '../../../state/partyStore';
import { CharacterAvatar } from '../../../ui/CharacterAvatar';
import { GlassCard } from '../../../ui/GlassCard';

export interface CharacterPickerProps {
  players: readonly PlayerView[];
  selfSessionId: string;
  onSelect: (characterId: CharacterId) => void;
}

export type CharacterCardState = 'own' | 'taken' | 'available';

export function getCharacterCardState(
  characterId: CharacterId,
  players: readonly PlayerView[],
  selfSessionId: string,
): { state: CharacterCardState; owner: PlayerView | null } {
  const owner = players.find((p) => p.characterId === characterId) ?? null;
  if (!owner) return { state: 'available', owner: null };
  return { state: owner.sessionId === selfSessionId ? 'own' : 'taken', owner };
}

const CardButton = chakra('button');

export function CharacterPicker({ players, selfSessionId, onSelect }: CharacterPickerProps) {
  return (
    <GlassCard as="section" aria-label="Choose your character">
      <Heading size="xl" color="pine.800" mb="4">
        Character selection
      </Heading>
      <SimpleGrid columns={{ base: 2, sm: 3 }} gap="3">
        {CHARACTER_IDS.map((id) => {
          const definition = CHARACTER_REGISTRY[id];
          const { state, owner } = getCharacterCardState(id, players, selfSessionId);
          const taken = state === 'taken';
          const own = state === 'own';
          return (
            <CardButton
              key={id}
              type="button"
              aria-pressed={own}
              disabled={taken}
              aria-label={
                taken ? `${definition.displayName}, taken by ${owner?.name ?? 'another player'}` : definition.displayName
              }
              onClick={() => {
                if (!taken && !own) onSelect(id);
              }}
              display="flex"
              flexDirection="column"
              alignItems="center"
              gap="2"
              p="3"
              minH="44px"
              borderRadius="2xl"
              borderWidth="3px"
              cursor={taken ? 'not-allowed' : 'pointer'}
              bg={own ? 'gold.50' : 'white'}
              borderColor={own ? 'gold.500' : 'snow.300'}
              boxShadow={own ? 'glow' : 'sm'}
              transitionProperty="transform, box-shadow"
              transitionDuration="0.15s"
              _hover={taken ? undefined : { transform: 'translateY(-3px)' }}
              _focusVisible={{ outline: '3px solid', outlineColor: 'gold.500', outlineOffset: '2px' }}
            >
              <CharacterAvatar characterId={id} size={84} muted={taken} />
              <Box textAlign="center" lineHeight="1.2">
                <Text fontWeight="700" color="pine.900">
                  {definition.displayName}
                </Text>
                <Text fontSize="xs" color="text.muted">
                  {taken ? `Taken by ${owner?.name ?? 'someone'}` : own ? '⭐ You' : definition.tagline}
                </Text>
              </Box>
            </CardButton>
          );
        })}
      </SimpleGrid>
    </GlassCard>
  );
}
