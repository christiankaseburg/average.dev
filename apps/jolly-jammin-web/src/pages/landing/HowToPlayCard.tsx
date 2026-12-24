import { Box, Flex, Heading, SimpleGrid, Stack, Text } from '@chakra-ui/react';
import { MINIGAME_IDS, MINIGAME_REGISTRY } from '@average.dev/jolly-jammin-shared';
import { ControlsCheatSheet } from '../../ui/ControlsCheatSheet';
import { GameIcon, type GameIconName } from '../../ui/GameIcon';

const STEPS: readonly { number: string; icon: GameIconName; title: string; text: string }[] = [
  {
    number: '1',
    icon: 'rocket',
    title: 'Host or Join',
    text: 'Start a fresh party or jump into an open room with a friend’s game code.',
  },
  {
    number: '2',
    icon: 'trophy',
    title: 'Pick Your Games',
    text: 'Choose a custom Tournament playlist or play a single favorite on repeat!',
  },
  {
    number: '3',
    icon: 'star',
    title: 'Play & Celebrate',
    text: 'Use arrow keys, WASD, or simple green & red touch buttons on phones.',
  },
];

/** Friendly how-to-play tab inside the centered home card. */
export function HowToPlayCard() {
  return (
    <Stack gap="5" data-testid="how-to-play-card">
      <SimpleGrid columns={{ base: 1, md: 3 }} gap="3">
        {STEPS.map((step) => (
          <Flex
            key={step.number}
            direction="column"
            gap="2"
            p="4"
            borderRadius="2xl"
            bg="#F6FAFE"
            borderWidth="2px"
            borderColor="ice.200"
          >
            <Flex align="center" gap="2">
              <Flex
                w="28px"
                h="28px"
                borderRadius="full"
                bg="cranberry.500"
                color="white"
                fontWeight="800"
                fontSize="sm"
                align="center"
                justify="center"
              >
                {step.number}
              </Flex>
              <GameIcon name={step.icon} size={22} />
              <Text fontWeight="700" color="pine.900" fontSize="md">
                {step.title}
              </Text>
            </Flex>
            <Text fontSize="sm" color="text.muted">
              {step.text}
            </Text>
          </Flex>
        ))}
      </SimpleGrid>

      <Box>
        <Heading size="md" color="pine.900" mb="2.5">
          Minigames
        </Heading>
        <SimpleGrid columns={{ base: 1, sm: 2, lg: 3 }} gap="2.5">
          {MINIGAME_IDS.map((id) => {
            const game = MINIGAME_REGISTRY[id];
            return (
              <Flex
                key={id}
                align="center"
                gap="2.5"
                p="2.5"
                borderRadius="xl"
                bg="white"
                borderWidth="2px"
                borderColor="snow.300"
              >
                <GameIcon name={game.iconKey} size={28} />
                <Box minW="0">
                  <Text fontWeight="700" fontSize="sm" color="pine.900" truncate>
                    {game.name}
                  </Text>
                  <Text fontSize="xs" color="text.muted" lineClamp={2}>
                    {game.blurb}
                  </Text>
                </Box>
              </Flex>
            );
          })}
        </SimpleGrid>
      </Box>

      <ControlsCheatSheet />
    </Stack>
  );
}
