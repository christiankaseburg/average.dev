import { Box, Flex, Text } from '@chakra-ui/react';
import { getSeasonTheme, type SeasonId } from '../../season/season';
import { GameIcon } from '../../ui/GameIcon';

export interface SeasonalDateBadgeProps {
  season: SeasonId;
  compact?: boolean;
}

/** Cute active-theme badge inspired by the seasonal mascot artwork. */
export function SeasonalDateBadge({ season, compact = false }: SeasonalDateBadgeProps) {
  const theme = getSeasonTheme(season);

  return (
    <Flex
      display="inline-flex"
      align="center"
      gap={compact ? '2' : '2.5'}
      px={compact ? '3' : '4'}
      py={compact ? '1.5' : '2'}
      borderRadius="full"
      borderWidth="2px"
      boxShadow="0 6px 18px -8px rgba(24, 67, 94, 0.25)"
      flexShrink={0}
      style={{
        background: theme.badgeBg,
        borderColor: theme.badgeBorder,
        color: theme.badgeText,
      }}
      data-testid="seasonal-date-badge"
    >
      <GameIcon name="season_emblem" season={season} size={compact ? 20 : 24} />
      <Box textAlign="left" lineHeight="1.15">
        <Text fontWeight="700" fontSize={compact ? 'xs' : 'sm'} whiteSpace="nowrap">
          {theme.label} Season Theme
        </Text>
        <Text
          fontSize={compact ? '10px' : 'xs'}
          opacity={0.8}
          whiteSpace="nowrap"
          display={compact ? { base: 'none', xl: 'block' } : 'block'}
        >
          {theme.monthRange} · {theme.tagline}
        </Text>
      </Box>
    </Flex>
  );
}
