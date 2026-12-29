import { memo } from 'react';
import { Box, Flex, Text } from '@chakra-ui/react';
import {
  CHARACTER_BUILD_PROFILES,
  type CharacterBuildType,
} from '@average.dev/palisade-shared';
import { HudHeartMedallionIcon, SwordGladiusIcon, WeaponMageStaffIcon } from '../ui';

export interface PlayerHealthHudProps {
  hp: number;
  maxHp?: number;
  buildType?: CharacterBuildType;
  playerName?: string;
  alive?: boolean;
}

function resolveBarColor(ratio: number): string {
  if (ratio > 0.6) {
    return 'linear-gradient(180deg, #e04d42 0%, #a8241d 100%)';
  }
  if (ratio > 0.25) {
    return 'linear-gradient(180deg, #f2be54 0%, #b86f12 100%)';
  }
  return 'linear-gradient(180deg, #ff5f52 0%, #8e1812 100%)';
}

/**
 * Top-left sculpted octagonal crest + tapered timber/bronze HP bar matching
 * both Desktop and Mobile Landscape gameplay HUD mockups.
 */
export const PlayerHealthHud = memo(function PlayerHealthHud({
  hp,
  maxHp = 100,
  buildType = 'regular',
  playerName,
  alive = true,
}: PlayerHealthHudProps) {
  const safeMax = Math.max(1, maxHp);
  const clampedHp = Math.max(0, Math.min(safeMax, Math.round(hp)));
  const ratio = clampedHp / safeMax;
  const pct = `${Math.round(ratio * 100)}%`;
  const profile = CHARACTER_BUILD_PROFILES[buildType];
  const displayName = playerName?.trim() || profile.label;

  return (
    <Flex
      role="status"
      aria-label={`Health ${clampedHp} out of ${safeMax}`}
      align="center"
      pointerEvents="auto"
      userSelect="none"
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
    >
      {/* Left overlapping octagonal heart medallion */}
      <Box
        position="relative"
        zIndex={2}
        flexShrink={0}
        mr="-14px"
        filter="drop-shadow(0 4px 10px rgba(0, 0, 0, 0.55))"
      >
        <HudHeartMedallionIcon size={54} />
      </Box>

      {/* Right tapered bar + recessed nameplate */}
      <Flex direction="column" w={{ base: '190px', sm: '246px' }}>
        {/* HP bar frame */}
        <Box
          position="relative"
          h="26px"
          pl="18px"
          pr="12px"
          bg="linear-gradient(180deg, #4b3a28 0%, #2a2016 100%)"
          borderWidth="2px"
          borderColor="#8d6f49"
          boxShadow="0 6px 16px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 224, 178, 0.25)"
          style={{
            clipPath: 'polygon(0 0, 96% 0, 100% 100%, 0 100%)',
          }}
          display="flex"
          alignItems="center"
        >
          <Box
            position="absolute"
            inset="3px"
            left="14px"
            right="8px"
            bg="#19130f"
            overflow="hidden"
          >
            {/* Ghost damage trail */}
            <Box
              position="absolute"
              insetY={0}
              left={0}
              w={pct}
              bg="rgba(240, 190, 110, 0.38)"
              transitionProperty="width"
              transitionDuration="0.45s"
              transitionTimingFunction="ease-out"
            />
            {/* Active HP fill */}
            <Box
              position="absolute"
              insetY={0}
              left={0}
              w={pct}
              bg={alive ? resolveBarColor(ratio) : '#595550'}
              boxShadow="inset 0 2px 0 rgba(255, 220, 200, 0.45)"
              transitionProperty="width, background"
              transitionDuration="0.16s"
              transitionTimingFunction="ease-out"
            />
          </Box>

          <Text
            position="relative"
            zIndex={1}
            fontFamily="heading"
            fontSize={{ base: '11px', sm: 'xs' }}
            fontWeight="800"
            color="#fff8eb"
            textShadow="0 1px 3px rgba(0, 0, 0, 0.92)"
            letterSpacing="0.04em"
            fontVariantNumeric="tabular-nums"
            whiteSpace="nowrap"
          >
            {alive ? `HP: ${clampedHp} / ${safeMax}` : 'DOWNED'}
          </Text>
        </Box>

        {/* Lower nameplate ribbon */}
        <Flex
          align="center"
          gap={1.5}
          w="76%"
          pl="18px"
          pr="10px"
          py="2px"
          bg="linear-gradient(180deg, rgba(46, 38, 30, 0.92) 0%, rgba(28, 22, 17, 0.92) 100%)"
          borderWidth="1.5px"
          borderTopWidth="0px"
          borderColor="#7b6140"
          borderBottomRightRadius="md"
          boxShadow="0 4px 10px rgba(0, 0, 0, 0.4)"
          title={profile.label}
        >
          <Box
            color={buildType === 'mage' ? '#7dd3fc' : '#f0be54'}
            display="inline-flex"
            flexShrink={0}
          >
            {buildType === 'mage' ? (
              <WeaponMageStaffIcon size={12} />
            ) : (
              <SwordGladiusIcon size={11} />
            )}
          </Box>
          <Text
            fontSize="11px"
            fontWeight="600"
            color="#efe5d1"
            truncate
            textShadow="0 1px 2px rgba(0,0,0,0.85)"
          >
            {displayName}
          </Text>
        </Flex>
      </Flex>
    </Flex>
  );
});
