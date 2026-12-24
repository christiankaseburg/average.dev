import { Badge, Flex, Grid, IconButton, Text, chakra } from '@chakra-ui/react';
import { GameIcon } from '../../ui/GameIcon';
import { JollyWordmark } from '../../ui/LobbyPrimitives';

export type LandingTab = 'play' | 'parties' | 'how-to-play';

export interface LandingHeaderProps {
  activeTab: LandingTab;
  openPartyCount: number;
  playerName: string;
  soundMuted: boolean;
  onSelectTab: (tab: LandingTab) => void;
  onEditName: () => void;
  onToggleSound: () => void;
  onOpenSettings: () => void;
}

const NavTabButton = chakra('button');
const PillButton = chakra('button');

const TABS: readonly { id: LandingTab; label: string }[] = [
  { id: 'play', label: 'Play' },
  { id: 'parties', label: 'Open Parties' },
  { id: 'how-to-play', label: 'How to Play' },
];

export function LandingHeader({
  activeTab,
  openPartyCount,
  playerName,
  soundMuted,
  onSelectTab,
  onEditName,
  onToggleSound,
  onOpenSettings,
}: LandingHeaderProps) {
  const hasName = playerName.trim().length > 0;

  return (
    <Grid
      as="header"
      w="full"
      maxW="1320px"
      mx="auto"
      alignItems="center"
      gap={{ base: '2', md: '3' }}
      gridTemplateColumns={{ base: '1fr auto', lg: '1fr auto 1fr' }}
      px={{ base: '3', md: '6' }}
      pt="max(0.75rem, env(safe-area-inset-top))"
      pb="2"
    >
      {/* Left: Brand wordmark */}
      <Flex align="center" justifySelf="start">
        <JollyWordmark onClick={() => onSelectTab('play')} />
      </Flex>

      {/* Center: Floating white pill navigation (dead-center with the card below on lg+) */}
      <Flex
        as="nav"
        aria-label="Main navigation"
        role="tablist"
        align="center"
        gap="1"
        bg="rgba(255, 255, 255, 0.94)"
        borderRadius="full"
        p="1"
        boxShadow="0 10px 26px -14px rgba(24, 67, 94, 0.35)"
        borderWidth="1px"
        borderColor="rgba(255,255,255,0.98)"
        gridColumn={{ base: '1 / -1', lg: 'auto' }}
        order={{ base: 3, lg: 2 }}
        justifySelf="center"
        w={{ base: 'full', lg: 'auto' }}
        justify="center"
        flexWrap="nowrap"
        overflowX="auto"
      >
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <NavTabButton
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelectTab(tab.id)}
              display="inline-flex"
              alignItems="center"
              gap="1.5"
              px={{ base: '3', md: '4' }}
              py="1.5"
              minH="34px"
              borderRadius="full"
              fontSize={{ base: 'xs', sm: 'sm' }}
              fontWeight="700"
              cursor="pointer"
              whiteSpace="nowrap"
              flexShrink={0}
              bg={active ? 'ice.100' : 'transparent'}
              color={active ? 'ice.800' : 'pine.800'}
              transitionProperty="background-color, color, transform"
              transitionDuration="0.15s"
              _hover={{ bg: active ? 'ice.100' : 'snow.100' }}
              _focusVisible={{ outline: '3px solid', outlineColor: 'gold.500', outlineOffset: '1px' }}
            >
              {tab.label}
              {tab.id === 'parties' && openPartyCount > 0 ? (
                <Badge colorPalette="pine" variant="solid" borderRadius="full" fontSize="10px" px="1.5">
                  {openPartyCount}
                </Badge>
              ) : null}
            </NavTabButton>
          );
        })}
      </Flex>

      {/* Right: Compact non-wrapping player pill + Sound toggle + Settings pill */}
      <Flex align="center" gap="1.5" order={{ base: 2, lg: 3 }} justifySelf="end" flexWrap="nowrap">
        <PillButton
          type="button"
          onClick={onEditName}
          display="inline-flex"
          alignItems="center"
          gap="1.5"
          bg="rgba(255, 255, 255, 0.94)"
          borderRadius="full"
          px={{ base: '2.5', sm: '3.5' }}
          py="1.5"
          minH={{ base: '36px', md: '40px' }}
          fontSize="xs"
          fontWeight="600"
          color="pine.900"
          boxShadow="0 8px 20px -12px rgba(24, 67, 94, 0.32)"
          borderWidth="1px"
          borderColor="rgba(255,255,255,0.98)"
          cursor="pointer"
          whiteSpace="nowrap"
          _hover={{ bg: 'white', transform: 'translateY(-1px)' }}
          _focusVisible={{ outline: '3px solid', outlineColor: 'gold.500', outlineOffset: '1px' }}
        >
          <Text as="span" color="text.muted" display={{ base: 'none', md: 'inline' }}>
            {hasName ? 'Playing as:' : 'Set name'}
          </Text>
          {hasName ? (
            <Text as="span" fontWeight="700" color="pine.900" maxW={{ base: '84px', sm: '140px' }} truncate>
              {playerName}
            </Text>
          ) : (
            <Text as="span" fontWeight="700" color="pine.900" display={{ base: 'inline', md: 'none' }}>
              Name
            </Text>
          )}
          <GameIcon name="medal_1" size={16} />
        </PillButton>

        <IconButton
          type="button"
          aria-label={soundMuted ? 'Unmute sound' : 'Mute sound'}
          aria-pressed={soundMuted}
          onClick={onToggleSound}
          size="sm"
          borderRadius="full"
          bg="rgba(255, 255, 255, 0.94)"
          color="pine.800"
          boxShadow="0 8px 20px -12px rgba(24, 67, 94, 0.32)"
          minW={{ base: '36px', md: '40px' }}
          minH={{ base: '36px', md: '40px' }}
          _hover={{ bg: 'white' }}
        >
          <GameIcon name={soundMuted ? 'volume_off' : 'volume_on'} size={17} />
        </IconButton>

        <PillButton
          type="button"
          aria-label="Settings"
          onClick={onOpenSettings}
          display="inline-flex"
          alignItems="center"
          justifyContent="center"
          gap="1.5"
          bg="rgba(255, 255, 255, 0.94)"
          borderRadius="full"
          px={{ base: '2', sm: '3.5' }}
          minW={{ base: '36px', md: '40px' }}
          minH={{ base: '36px', md: '40px' }}
          fontSize="xs"
          fontWeight="700"
          color="pine.900"
          boxShadow="0 8px 20px -12px rgba(24, 67, 94, 0.32)"
          borderWidth="1px"
          borderColor="rgba(255,255,255,0.98)"
          cursor="pointer"
          whiteSpace="nowrap"
          _hover={{ bg: 'white', transform: 'translateY(-1px)' }}
          _focusVisible={{ outline: '3px solid', outlineColor: 'gold.500', outlineOffset: '1px' }}
        >
          <Text as="span" display={{ base: 'none', sm: 'inline' }}>
            Settings
          </Text>
          <GameIcon name="settings" size={17} />
        </PillButton>
      </Flex>
    </Grid>
  );
}
