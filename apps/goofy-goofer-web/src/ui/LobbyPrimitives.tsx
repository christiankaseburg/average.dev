import { Box, Flex, Heading, Text, chakra, type BoxProps } from '@chakra-ui/react';
import type { ReactNode } from 'react';
import { getSeasonTheme, type SeasonId } from '../season/season';
import { CharacterAvatar } from './CharacterAvatar';
import { GameIcon, type GameIconName } from './GameIcon';
import { GlassCard } from './GlassCard';
import { SeasonalBackdrop } from './SeasonalBackdrop';
import { SeasonalScenery } from './SeasonalScenery';
import type { CharacterId } from '@average.dev/goofy-goofer-shared';

/** Compact brand wordmark shared by the Home and Lobby headers. */
export function GoofyWordmark({ onClick }: { onClick?: () => void }) {
  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      style={{
        background: 'transparent',
        border: 'none',
        padding: 0,
        textAlign: 'left',
        cursor: onClick ? 'pointer' : 'default',
        lineHeight: 0.92,
        flexShrink: 0,
      }}
    >
      <Text
        fontFamily="heading"
        fontWeight="800"
        fontSize={{ base: 'lg', md: '2xl' }}
        color="cranberry.600"
        textShadow="0 2px 0 #fff"
        lineHeight="0.92"
      >
        Goofy
      </Text>
      <Text
        fontFamily="heading"
        fontWeight="800"
        fontSize={{ base: 'lg', md: '2xl' }}
        color="pine.600"
        textShadow="0 2px 0 #fff"
        lineHeight="0.92"
      >
        Goofer
      </Text>
      <Text
        fontSize="8px"
        fontWeight="800"
        letterSpacing="0.06em"
        color="pine.800"
        textTransform="uppercase"
        mt="0.5"
        display={{ base: 'none', sm: 'block' }}
      >
        The Official Home of Silliness!
      </Text>
    </Wrapper>
  );
}

/** Shared full-viewport page shell with seasonal gradient, SVG landscape, and ambient particles. */
export function PartyPageShell({
  season = 'winter',
  particleCount = 24,
  lockViewport = false,
  children,
}: {
  season?: SeasonId;
  particleCount?: number;
  /** Keep the shell exactly 100dvh on desktop so inner panels handle their own scroll. */
  lockViewport?: boolean;
  children: ReactNode;
}) {
  const theme = getSeasonTheme(season);
  return (
    <Box
      position="relative"
      h="100dvh"
      overflowY={lockViewport ? 'hidden' : 'auto'}
      overflowX="hidden"
      style={{ background: theme.backgroundGradient }}
    >
      <SeasonalScenery season={season} />
      <SeasonalBackdrop season={season} count={particleCount} />
      <Box position="relative" zIndex={1} h={lockViewport ? '100%' : undefined} minH="100%">
        {children}
      </Box>
    </Box>
  );
}

/** Standardized frosted section card with heading, optional icon, and trailing badge slot. */
export interface SectionCardProps extends Omit<BoxProps, 'title'> {
  title: ReactNode;
  icon?: GameIconName;
  season?: SeasonId;
  subtitle?: ReactNode;
  headerRight?: ReactNode;
  children: ReactNode;
}

export function SectionCard({
  title,
  icon,
  season,
  subtitle,
  headerRight,
  children,
  ...rest
}: SectionCardProps) {
  return (
    <GlassCard
      bg="rgba(255, 255, 255, 0.95)"
      borderRadius="3xl"
      borderWidth="1.5px"
      borderColor="rgba(255, 255, 255, 0.98)"
      boxShadow="0 18px 42px -18px rgba(24, 67, 94, 0.24), 0 2px 0 rgba(255,255,255,0.9) inset"
      {...rest}
    >
      <Flex align="center" justify="space-between" gap="2" mb={subtitle ? '1' : '3'} flexShrink={0}>
        <Heading size="xl" color="pine.900" display="flex" alignItems="center" gap="2">
          {icon ? <GameIcon name={icon} season={season} size={24} /> : null}
          {title}
        </Heading>
        {headerRight}
      </Flex>
      {subtitle ? (
        <Text fontSize="sm" color="text.muted" mb="3" flexShrink={0}>
          {subtitle}
        </Text>
      ) : null}
      {children}
    </GlassCard>
  );
}

const TileButton = chakra('button');

/** Reusable interactive tile used in CharacterPicker, ModePicker, and other lobby pickers. */
export interface SelectableTileProps {
  selected: boolean;
  disabled?: boolean;
  interactive?: boolean;
  ariaLabel?: string;
  accent?: 'pine' | 'gold' | 'ice';
  direction?: 'row' | 'column';
  onClick: () => void;
  children: ReactNode;
}

export function SelectableTile({
  selected,
  disabled = false,
  interactive = true,
  ariaLabel,
  accent = 'pine',
  direction = 'row',
  onClick,
  children,
}: SelectableTileProps) {
  const isClickable = interactive && !disabled;
  const bg = selected
    ? accent === 'gold'
      ? '#FFF9E5'
      : accent === 'ice'
        ? '#EEF8FF'
        : '#EFFAF3'
    : 'white';
  const borderColor = selected
    ? accent === 'gold'
      ? 'gold.500'
      : accent === 'ice'
        ? 'ice.500'
        : 'pine.500'
    : 'snow.300';
  const boxShadow = selected
    ? accent === 'gold'
      ? 'glow'
      : accent === 'ice'
        ? '0 0 0 3px rgba(59,165,222,0.22)'
        : '0 0 0 3px rgba(46,139,87,0.20)'
    : 'sm';

  return (
    <TileButton
      type="button"
      aria-pressed={selected}
      aria-disabled={!interactive || disabled}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => {
        if (isClickable) onClick();
      }}
      display="flex"
      flexDirection={direction}
      alignItems="center"
      gap={direction === 'column' ? '2' : '3'}
      textAlign={direction === 'column' ? 'center' : 'left'}
      w="full"
      p={direction === 'column' ? '2.5' : '3.5'}
      minH="44px"
      borderRadius="2xl"
      borderWidth="2.5px"
      bg={bg}
      borderColor={borderColor}
      boxShadow={boxShadow}
      cursor={disabled ? 'not-allowed' : interactive ? 'pointer' : 'default'}
      transitionProperty="transform, box-shadow, border-color, background-color"
      transitionDuration="0.15s"
      _hover={isClickable && !selected ? { transform: 'translateY(-1px)' } : undefined}
      _focusVisible={{ outline: '3px solid', outlineColor: 'gold.500', outlineOffset: '2px' }}
    >
      {children}
    </TileButton>
  );
}

/** Reusable row displaying a player avatar, display name, subtitle/badges, and trailing slot. */
export interface PlayerBadgeRowProps {
  name: string;
  characterId: CharacterId | '';
  isSelf?: boolean;
  highlight?: boolean;
  dimmed?: boolean;
  subtitle?: ReactNode;
  badges?: ReactNode;
  avatarSize?: number;
  rightSlot?: ReactNode;
  leftSlot?: ReactNode;
}

export function PlayerBadgeRow({
  name,
  characterId,
  isSelf = false,
  highlight = false,
  dimmed = false,
  subtitle,
  badges,
  avatarSize = 44,
  rightSlot,
  leftSlot,
}: PlayerBadgeRowProps) {
  return (
    <Flex
      align="center"
      gap="2.5"
      p="2"
      pr="3"
      bg={highlight ? 'gold.100' : 'white'}
      borderRadius="2xl"
      borderWidth="2px"
      borderColor={isSelf ? 'gold.500' : 'snow.300'}
      opacity={dimmed ? 0.72 : 1}
    >
      {leftSlot}
      <CharacterAvatar characterId={characterId} size={avatarSize} muted={dimmed} />
      <Box flex="1" minW="0">
        <Flex align="center" gap="1.5" wrap="wrap">
          <Text fontWeight="700" color="pine.900" truncate maxW="full" fontSize="sm">
            {name}
            {isSelf ? ' (you)' : ''}
          </Text>
          {badges}
        </Flex>
        {subtitle ? (
          <Text fontSize="xs" color="text.muted" truncate>
            {subtitle}
          </Text>
        ) : null}
      </Box>
      {rightSlot}
    </Flex>
  );
}
