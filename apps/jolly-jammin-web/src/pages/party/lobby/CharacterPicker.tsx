import { Badge, Box, Button, Flex, Text, chakra } from '@chakra-ui/react';
import { CHARACTER_IDS, CHARACTER_REGISTRY, type CharacterId } from '@average.dev/jolly-jammin-shared';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useState } from 'react';
import type { PlayerView } from '../../../state/partyStore';
import { CharacterAvatar } from '../../../ui/CharacterAvatar';
import { GameIcon } from '../../../ui/GameIcon';
import { SectionCard } from '../../../ui/LobbyPrimitives';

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

const NavPill = chakra('button');
const DotButton = chakra('button');

/** Carousel character picker with themed Previous / Next buttons. */
export function CharacterPicker({ players, selfSessionId, onSelect }: CharacterPickerProps) {
  const reduce = useReducedMotion();
  const selfCharacterId = players.find((p) => p.sessionId === selfSessionId)?.characterId ?? '';

  const [viewIndex, setViewIndex] = useState<number>(() => {
    const idx = CHARACTER_IDS.indexOf(selfCharacterId as CharacterId);
    return idx >= 0 ? idx : 0;
  });
  const [direction, setDirection] = useState<number>(1);

  useEffect(() => {
    const idx = CHARACTER_IDS.indexOf(selfCharacterId as CharacterId);
    if (idx >= 0) setViewIndex(idx);
  }, [selfCharacterId]);

  const count = CHARACTER_IDS.length;
  const activeId = CHARACTER_IDS[viewIndex];
  const definition = CHARACTER_REGISTRY[activeId];
  const { state, owner } = getCharacterCardState(activeId, players, selfSessionId);
  const taken = state === 'taken';
  const own = state === 'own';

  const goPrev = (): void => {
    setDirection(-1);
    setViewIndex((prev) => (prev - 1 + count) % count);
  };

  const goNext = (): void => {
    setDirection(1);
    setViewIndex((prev) => (prev + 1) % count);
  };

  const jumpTo = (index: number): void => {
    setDirection(index >= viewIndex ? 1 : -1);
    setViewIndex(index);
  };

  return (
    <SectionCard
      as="section"
      title="Character"
      aria-label="Choose your character"
      headerRight={
        <Badge colorPalette="ice" variant="subtle" borderRadius="full" px="2.5" fontSize="xs">
          {viewIndex + 1} / {count}
        </Badge>
      }
      p={{ base: '3.5', md: '4' }}
    >
      <Flex align="center" justify="space-between" gap={{ base: '2', sm: '4' }}>
        <NavPill
          type="button"
          aria-label="Previous character"
          onClick={goPrev}
          display="inline-flex"
          alignItems="center"
          justifyContent="center"
          gap="1"
          minH="48px"
          minW="48px"
          px={{ base: '2.5', sm: '4' }}
          borderRadius="full"
          bg="snow.100"
          color="#16324F"
          borderWidth="2px"
          borderColor="ice.200"
          boxShadow="sm"
          fontWeight="700"
          fontSize="sm"
          cursor="pointer"
          flexShrink={0}
          transitionProperty="transform, background-color, border-color"
          transitionDuration="0.14s"
          _hover={{ bg: 'ice.50', borderColor: 'ice.400', transform: 'translateX(-2px)' }}
          _active={{ transform: 'scale(0.96)' }}
          _focusVisible={{ outline: '3px solid', outlineColor: 'gold.500', outlineOffset: '2px' }}
        >
          <GameIcon name="chevron_left" size={20} />
          <Text as="span" display={{ base: 'none', sm: 'inline' }}>
            Prev
          </Text>
        </NavPill>

        <Box flex="1" minW="0" overflow="hidden">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeId}
              initial={reduce ? undefined : { opacity: 0, x: direction * 28 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduce ? undefined : { opacity: 0, x: direction * -28 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
            >
              <Flex
                direction={{ base: 'column', sm: 'row' }}
                align="center"
                justify="center"
                gap={{ base: '3', sm: '5' }}
                p={{ base: '2.5', sm: '3' }}
                borderRadius="2xl"
                borderWidth="2.5px"
                bg={own ? '#FFF9E5' : taken ? 'snow.100' : '#F8FCFF'}
                borderColor={own ? 'gold.500' : taken ? 'snow.300' : 'ice.200'}
                boxShadow={own ? 'glow' : 'sm'}
              >
                <CharacterAvatar characterId={activeId} size={80} muted={taken} />
                <Flex
                  direction="column"
                  align={{ base: 'center', sm: 'flex-start' }}
                  textAlign={{ base: 'center', sm: 'left' }}
                  gap="1.5"
                  minW="0"
                >
                  <Flex align="center" gap="2" wrap="wrap" justify={{ base: 'center', sm: 'flex-start' }}>
                    <Text fontWeight="800" fontSize={{ base: 'xl', md: '2xl' }} color="#16324F" lineHeight="1.1">
                      {definition.displayName}
                    </Text>
                    {own ? (
                      <Badge colorPalette="gold" variant="solid" borderRadius="full" px="2" gap="1">
                        <GameIcon name="star" size={12} />
                        You
                      </Badge>
                    ) : null}
                  </Flex>
                  <Text fontSize="sm" color="text.muted">
                    {taken ? `Taken by ${owner?.name ?? 'another player'}` : definition.tagline}
                  </Text>
                  <Button
                    mt="1"
                    size="sm"
                    minH="40px"
                    px="5"
                    colorPalette={own ? 'gold' : taken ? 'ice' : 'pine'}
                    variant={own ? 'solid' : taken ? 'subtle' : 'solid'}
                    aria-pressed={own}
                    disabled={taken}
                    onClick={() => {
                      if (!taken && !own) onSelect(activeId);
                    }}
                  >
                    {own ? (
                      <>
                        <GameIcon name="check" size={16} />
                        Selected
                      </>
                    ) : taken ? (
                      'Unavailable'
                    ) : (
                      `Pick ${definition.displayName}`
                    )}
                  </Button>
                </Flex>
              </Flex>
            </motion.div>
          </AnimatePresence>
        </Box>

        <NavPill
          type="button"
          aria-label="Next character"
          onClick={goNext}
          display="inline-flex"
          alignItems="center"
          justifyContent="center"
          gap="1"
          minH="48px"
          minW="48px"
          px={{ base: '2.5', sm: '4' }}
          borderRadius="full"
          bg="snow.100"
          color="#16324F"
          borderWidth="2px"
          borderColor="ice.200"
          boxShadow="sm"
          fontWeight="700"
          fontSize="sm"
          cursor="pointer"
          flexShrink={0}
          transitionProperty="transform, background-color, border-color"
          transitionDuration="0.14s"
          _hover={{ bg: 'ice.50', borderColor: 'ice.400', transform: 'translateX(2px)' }}
          _active={{ transform: 'scale(0.96)' }}
          _focusVisible={{ outline: '3px solid', outlineColor: 'gold.500', outlineOffset: '2px' }}
        >
          <Text as="span" display={{ base: 'none', sm: 'inline' }}>
            Next
          </Text>
          <GameIcon name="chevron_right" size={20} />
        </NavPill>
      </Flex>

      {/* Indicator dots to jump straight to any character */}
      <Flex justify="center" align="center" gap="2" mt="2" role="tablist" aria-label="Character slots">
        {CHARACTER_IDS.map((id, index) => {
          const item = CHARACTER_REGISTRY[id];
          const itemState = getCharacterCardState(id, players, selfSessionId).state;
          const active = index === viewIndex;
          return (
            <DotButton
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              aria-label={`View ${item.displayName}`}
              onClick={() => jumpTo(index)}
              w={active ? '24px' : '10px'}
              h="10px"
              borderRadius="full"
              cursor="pointer"
              bg={
                itemState === 'own'
                  ? 'gold.500'
                  : itemState === 'taken'
                    ? 'snow.400'
                    : active
                      ? 'ice.500'
                      : 'snow.300'
              }
              transitionProperty="width, background-color"
              transitionDuration="0.16s"
            />
          );
        })}
      </Flex>
    </SectionCard>
  );
}
