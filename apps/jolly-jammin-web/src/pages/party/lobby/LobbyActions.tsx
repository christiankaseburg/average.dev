import { Button, Flex, Text } from '@chakra-ui/react';
import type { PlayerView } from '../../../state/partyStore';
import { GameIcon } from '../../../ui/GameIcon';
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
      bg="rgba(255, 255, 255, 0.96)"
      borderRadius="3xl"
      borderWidth="1.5px"
      borderColor="rgba(255, 255, 255, 0.98)"
      boxShadow="0 14px 36px -18px rgba(24, 67, 94, 0.28)"
      py="3"
      px={{ base: '4', md: '5' }}
      flexShrink={0}
      aria-label="Party actions"
    >
      <Flex gap="3" wrap="wrap" align="center" justify="space-between" direction={{ base: 'column', md: 'row' }}>
        <Flex gap="2.5" wrap="wrap" w={{ base: 'full', md: 'auto' }}>
          <Button
            flex={{ base: '1', md: 'none' }}
            size="md"
            colorPalette={ready ? 'pine' : 'gold'}
            variant="solid"
            disabled={!hasCharacter}
            aria-pressed={ready}
            onClick={onToggleReady}
          >
            {ready ? (
              <>
                <GameIcon name="ready" size={18} />
                Ready!
              </>
            ) : (
              'Ready up'
            )}
          </Button>
          {isLeader ? (
            <Button
              flex={{ base: '1', md: 'none' }}
              size="md"
              colorPalette="cranberry"
              disabled={startBlockReason !== null}
              onClick={onStart}
            >
              <GameIcon name="rocket" size={18} />
              Start
            </Button>
          ) : null}
        </Flex>
        <Text flex="1" textAlign="center" color="text.muted" fontSize="sm" fontWeight="600" role="status" minH="1.4em">
          {hint}
        </Text>
        <Button
          size="sm"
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
