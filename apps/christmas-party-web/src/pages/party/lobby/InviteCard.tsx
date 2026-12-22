import { Box, Button, Flex, Heading, Text } from '@chakra-ui/react';
import { toaster } from '../../../ui/toaster';

export interface InviteCardProps {
  lobbyName: string;
  roomId: string;
  /** e.g. `https://example.com`. */
  origin: string;
}

export function buildJoinUrl(origin: string, roomId: string): string {
  return `${origin}/party/${roomId}`;
}

async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toaster.create({ description: 'Invite link copied! 🎁', type: 'success' });
  } catch {
    toaster.create({ description: 'Could not copy. Share the room code instead.', type: 'warning' });
  }
}

export function InviteCard({ lobbyName, roomId, origin }: InviteCardProps) {
  const joinUrl = buildJoinUrl(origin, roomId);
  return (
    <Flex
      as="header"
      align="center"
      justify="space-between"
      gap="4"
      wrap="wrap"
      bgGradient="to-r"
      gradientFrom="cranberry.500"
      gradientTo="cranberry.700"
      color="white"
      borderRadius="card"
      boxShadow="card"
      px={{ base: '4', md: '6' }}
      py="4"
    >
      <Box minW="0">
        <Heading as="h1" size="2xl" truncate>
          🎄 {lobbyName || 'Christmas Party'}
        </Heading>
        <Text opacity={0.9} fontSize="sm" mt="1">
          Invite friends with the room code or link
        </Text>
      </Box>
      <Flex align="center" gap="3" wrap="wrap">
        <Box textAlign="center" bg="whiteAlpha.300" borderRadius="xl" px="4" py="1">
          <Text fontSize="xs" textTransform="uppercase" letterSpacing="0.1em">
            Room code
          </Text>
          <Text fontWeight="700" fontSize="xl" letterSpacing="0.08em" data-testid="room-code">
            {roomId}
          </Text>
        </Box>
        <Button
          colorPalette="gold"
          size="sm"
          aria-label={`Copy invite link ${joinUrl}`}
          onClick={() => void copyText(joinUrl)}
        >
          📋 Copy link
        </Button>
      </Flex>
    </Flex>
  );
}
