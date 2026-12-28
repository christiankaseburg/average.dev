import { Badge, Box, Flex, Text } from '@chakra-ui/react';
import { Heart, Sparkles, Sword } from 'lucide-react';
import {
  CHARACTER_BUILD_PROFILES,
  type CharacterBuildType,
} from '@average.dev/palisade-shared';

export interface PlayerHealthHudProps {
  hp: number;
  maxHp?: number;
  buildType?: CharacterBuildType;
  alive?: boolean;
}

function resolveBarColor(ratio: number): string {
  if (ratio > 0.6) {
    return 'meadow.500';
  }
  if (ratio > 0.25) {
    return 'banner.500';
  }
  return 'red.500';
}

export function PlayerHealthHud({
  hp,
  maxHp = 100,
  buildType = 'regular',
  alive = true,
}: PlayerHealthHudProps) {
  const safeMax = Math.max(1, maxHp);
  const clampedHp = Math.max(0, Math.min(safeMax, Math.round(hp)));
  const ratio = clampedHp / safeMax;
  const pct = `${Math.round(ratio * 100)}%`;
  const profile = CHARACTER_BUILD_PROFILES[buildType];

  return (
    <Box
      role="status"
      aria-label={`Health ${clampedHp} out of ${safeMax}`}
      w={{ base: '240px', sm: '296px' }}
      px={3}
      py={2}
      borderRadius="xl"
      bg="rgba(22, 24, 28, 0.88)"
      borderWidth="1px"
      borderColor="whiteAlpha.200"
      boxShadow="0 10px 24px -12px rgba(0, 0, 0, 0.8)"
      backdropFilter="blur(8px)"
      pointerEvents="auto"
    >
      <Flex justify="space-between" align="center" mb={1.5} gap={2}>
        <Flex align="center" gap={1.5}>
          <Heart
            size={14}
            color={alive ? '#f87171' : '#9ca3af'}
            fill={alive && ratio > 0 ? '#ef4444' : 'none'}
            aria-hidden="true"
          />
          <Text fontSize="xs" fontWeight="700" color="stone.50" letterSpacing="0.04em">
            {alive ? `${clampedHp} / ${safeMax} HP` : 'DOWNED'}
          </Text>
        </Flex>
        <Badge
          size="xs"
          px={2}
          py={0.5}
          borderRadius="full"
          bg={buildType === 'mage' ? 'rgba(56, 189, 248, 0.2)' : 'rgba(214, 158, 46, 0.22)'}
          color={buildType === 'mage' ? '#7dd3fc' : '#f6e05e'}
          display="inline-flex"
          alignItems="center"
          gap={1}
        >
          {buildType === 'mage' ? (
            <Sparkles size={10} aria-hidden="true" />
          ) : (
            <Sword size={10} aria-hidden="true" />
          )}
          {profile.label}
        </Badge>
      </Flex>

      <Box
        position="relative"
        w="full"
        h="10px"
        borderRadius="full"
        bg="rgba(255, 255, 255, 0.1)"
        overflow="hidden"
      >
        <Box
          position="absolute"
          insetY={0}
          left={0}
          w={pct}
          bg="rgba(254, 202, 202, 0.65)"
          transitionProperty="width"
          transitionDuration="0.45s"
          transitionTimingFunction="ease-out"
        />
        <Box
          position="absolute"
          insetY={0}
          left={0}
          w={pct}
          bg={resolveBarColor(ratio)}
          transitionProperty="width, background-color"
          transitionDuration="0.16s"
          transitionTimingFunction="ease-out"
        />
      </Box>
    </Box>
  );
}
