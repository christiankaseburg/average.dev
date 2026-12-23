import { Button, Flex, Text } from '@chakra-ui/react';
import type { PlayerView } from '../../../state/partyStore';
import { GlassCard } from '../../../ui/GlassCard';

export interface LobbyActionsProps {
  self: PlayerView | null;
  isLeader: boolean;
  /** `null` = the party can start. */
  startBlockReason: string | null;
  onToggleReady: () => void;
  onStart: () => void;
  onLeave: () => void;
  onDisband: () => void;
}

export function LobbyActions({
  self,
  isLeader,
  startBlockReason,
  onToggleReady,
  onStart,
  onLeave,
  onDisband,
}: LobbyActionsProps) {
  const hasCharacter = Boolean(self?.characterId);
  const ready = Boolean(self?.isReady);
  const hint = isLeader
    ? startBlockReason
    : hasCharacter
      ? 'Waiting for the leader to start…'
      : 'Pick a character to get ready!';

  return (
    <GlassCard
      position="sticky"
      bottom="0"
      pb="max(1rem, env(safe-area-inset-bottom))"
      aria-label="Party actions"
    >
      <Flex gap="3" wrap="wrap" align="center" justify="space-between" direction={{ base: 'column', md: 'row' }}>
        <Flex gap="3" wrap="wrap" w={{ base: 'full', md: 'auto' }}>
          <Button
            flex={{ base: '1', md: 'none' }}
            size="lg"
            colorPalette={ready ? 'pine' : 'gold'}
            variant={ready ? 'solid' : 'solid'}
            disabled={!hasCharacter}
            aria-pressed={ready}
            onClick={onToggleReady}
          >
            {ready ? '✅ Ready!' : 'Ready up'}
          </Button>
          {isLeader ? (
            <Button
              flex={{ base: '1', md: 'none' }}
              size="lg"
              colorPalette="cranberry"
              disabled={startBlockReason !== null}
              onClick={onStart}
            >
              🚀 Start
            </Button>
          ) : null}
        </Flex>
        <Text flex="1" textAlign="center" color="text.muted" role="status" minH="1.5em">
          {hint}
        </Text>
        <Button
          size="md"
          variant="outline"
          colorPalette="cranberry"
          w={{ base: 'full', md: 'auto' }}
          onClick={isLeader ? onDisband : onLeave}
        >
          {isLeader ? 'Disband party' : 'Leave party'}
        </Button>
      </Flex>
    </GlassCard>
  );
}
