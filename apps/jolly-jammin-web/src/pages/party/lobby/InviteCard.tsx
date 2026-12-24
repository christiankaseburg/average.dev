import { Box, Button, Flex, Heading, Text, chakra } from '@chakra-ui/react';
import type { SeasonId } from '../../../season/season';
import { GameIcon } from '../../../ui/GameIcon';
import { JollyWordmark } from '../../../ui/LobbyPrimitives';
import { toaster } from '../../../ui/toaster';
import { SeasonalDateBadge } from '../../landing/SeasonalDateBadge';

export interface InviteCardProps {
  lobbyName: string;
  roomId: string;
  /** e.g. `https://jollyjammin.com`. */
  origin: string;
  season?: SeasonId;
  onOpenSettings?: () => void;
}

export function buildJoinUrl(origin: string, roomId: string): string {
  return `${origin}/party/${roomId}`;
}

async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toaster.create({ description: 'Invite link copied!', type: 'success' });
  } catch {
    toaster.create({ description: 'Could not copy. Share the room code instead.', type: 'warning' });
  }
}

const PillButton = chakra('button');

/** Floating single-row lobby header bar matching the Home page aesthetic. */
export function InviteCard({ lobbyName, roomId, origin, season = 'winter', onOpenSettings }: InviteCardProps) {
  const joinUrl = buildJoinUrl(origin, roomId);
  return (
    <Flex
      as="header"
      w="full"
      align="center"
      justify="space-between"
      gap={{ base: '1.5', sm: '3' }}
      flexWrap="nowrap"
      flexShrink={0}
    >
      {/* Left: brand + room name pill + theme badge (xl+ only) */}
      <Flex align="center" gap={{ base: '2', md: '3' }} minW="0" flex="1" flexWrap="nowrap">
        <JollyWordmark />
        <Flex
          align="center"
          bg="rgba(255,255,255,0.95)"
          borderRadius="full"
          px={{ base: '2.5', md: '4' }}
          py={{ base: '1', md: '1.5' }}
          boxShadow="0 10px 24px -14px rgba(24, 67, 94, 0.35)"
          borderWidth="1.5px"
          borderColor="rgba(255,255,255,0.98)"
          minW="0"
          maxW={{ base: '125px', sm: '220px', md: '320px' }}
        >
          <Heading as="h1" size={{ base: 'xs', sm: 'sm', md: 'md' }} color="#16324F" truncate>
            {lobbyName || 'Jolly Jammin'}
          </Heading>
        </Flex>
        <Box display={{ base: 'none', xl: 'block' }} flexShrink={0}>
          <SeasonalDateBadge season={season} compact />
        </Box>
      </Flex>

      {/* Right: compact non-wrapping room code + copy link + settings */}
      <Flex
        align="center"
        gap={{ base: '1', sm: '2' }}
        flexWrap="nowrap"
        flexShrink={0}
        bg="rgba(255,255,255,0.95)"
        borderRadius="full"
        p="1"
        pl={{ base: '2.5', sm: '3.5' }}
        boxShadow="0 10px 24px -14px rgba(24, 67, 94, 0.35)"
        borderWidth="1.5px"
        borderColor="rgba(255,255,255,0.98)"
      >
        <Flex align="baseline" gap="1.5" flexShrink={0}>
          <Text
            fontSize="10px"
            fontWeight="700"
            textTransform="uppercase"
            letterSpacing="0.08em"
            color="text.muted"
            display={{ base: 'none', sm: 'inline' }}
          >
            Code
          </Text>
          <Text
            fontWeight="800"
            fontSize={{ base: 'xs', sm: 'sm' }}
            letterSpacing="0.04em"
            color="#16324F"
            whiteSpace="nowrap"
            data-testid="room-code"
          >
            {roomId}
          </Text>
        </Flex>
        <Button
          colorPalette="gold"
          size="sm"
          minH="34px"
          px={{ base: '2.5', sm: '3.5' }}
          fontSize="xs"
          whiteSpace="nowrap"
          flexShrink={0}
          aria-label={`Copy invite link ${joinUrl}`}
          onClick={() => void copyText(joinUrl)}
        >
          <GameIcon name="copy" size={14} />
          <Text as="span" display={{ base: 'none', sm: 'inline' }}>
            Copy link
          </Text>
        </Button>
        {onOpenSettings ? (
          <PillButton
            type="button"
            onClick={onOpenSettings}
            aria-label="Settings"
            display="inline-flex"
            alignItems="center"
            justifyContent="center"
            w="34px"
            h="34px"
            borderRadius="full"
            bg="snow.100"
            color="pine.800"
            cursor="pointer"
            flexShrink={0}
            _hover={{ bg: 'snow.200' }}
          >
            <GameIcon name="settings" size={17} />
          </PillButton>
        ) : null}
      </Flex>
    </Flex>
  );
}
