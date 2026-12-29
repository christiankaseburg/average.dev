import { Box, Flex, Input, Stack, Text, chakra } from '@chakra-ui/react';
import { X } from 'lucide-react';
import { useEffect, type FormEvent } from 'react';
import {
  BronzeKeyIcon,
  PalisadeButton,
  PalisadePanel,
} from '../../../components/ui';

export interface JoinWithCodeDialogProps {
  isOpen: boolean;
  playerName: string;
  joinInput: string;
  error?: string;
  onPlayerNameChange: (value: string) => void;
  onJoinInputChange: (value: string) => void;
  onSubmit: (event: FormEvent) => void;
  onClose: () => void;
}

/**
 * Carved stone dialog allowing players to join any room directly by code or invite URL.
 */
export function JoinWithCodeDialog({
  isOpen,
  playerName,
  joinInput,
  error = '',
  onPlayerNameChange,
  onJoinInputChange,
  onSubmit,
  onClose,
}: JoinWithCodeDialogProps) {
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <Flex
      role="dialog"
      aria-modal="true"
      aria-label="Join with room code"
      position="fixed"
      inset={0}
      zIndex={60}
      align="center"
      justify="center"
      p={4}
      bg="rgba(10, 14, 22, 0.72)"
      backdropFilter="blur(6px)"
      onClick={onClose}
    >
      <PalisadePanel
        variant="stone"
        title="Join With Code"
        showLaurels={true}
        maxW="440px"
        w="full"
        p={{ base: 5, md: 6 }}
        onClick={(event) => event.stopPropagation()}
      >
        <chakra.button
          type="button"
          aria-label="Close join dialog"
          position="absolute"
          top="12px"
          right="12px"
          display="inline-flex"
          alignItems="center"
          justifyContent="center"
          w="32px"
          h="32px"
          borderRadius="md"
          color="var(--palisade-text-muted)"
          cursor="pointer"
          _hover={{ bg: 'var(--palisade-row-hover)', color: 'var(--palisade-text)' }}
          onClick={onClose}
        >
          <X size={18} aria-hidden="true" />
        </chakra.button>

        <Stack as="form" gap={4} onSubmit={onSubmit}>
          <Text fontSize="sm" color="var(--palisade-text-muted)">
            Paste a shared Palisade invite link or room code from another player.
          </Text>

          <Box>
            <chakra.label
              htmlFor="dialog-player-name"
              fontSize="xs"
              fontWeight="700"
              letterSpacing="0.08em"
              textTransform="uppercase"
              color="var(--palisade-text-muted)"
              display="block"
              mb={1}
            >
              Player Name
            </chakra.label>
            <Input
              id="dialog-player-name"
              value={playerName}
              placeholder="Settler"
              bg="var(--palisade-input-bg)"
              borderColor="var(--palisade-input-border)"
              borderWidth="1.5px"
              color="var(--palisade-text)"
              minH="44px"
              onChange={(event) => onPlayerNameChange(event.target.value)}
            />
          </Box>

          <Box>
            <chakra.label
              htmlFor="dialog-room-code"
              fontSize="xs"
              fontWeight="700"
              letterSpacing="0.08em"
              textTransform="uppercase"
              color="var(--palisade-text-muted)"
              display="block"
              mb={1}
            >
              Room Code or Share Link
            </chakra.label>
            <Input
              id="dialog-room-code"
              value={joinInput}
              placeholder="e.g. abc123 or http://.../game/abc123"
              bg="var(--palisade-input-bg)"
              borderColor="var(--palisade-input-border)"
              borderWidth="1.5px"
              color="var(--palisade-text)"
              minH="44px"
              onChange={(event) => onJoinInputChange(event.target.value)}
            />
          </Box>

          {error && (
            <Text role="alert" fontSize="xs" fontWeight="600" color="#c53030">
              {error}
            </Text>
          )}

          <Flex justify="flex-end" gap={2.5} pt={1}>
            <PalisadeButton type="button" variant="stone" size="sm" onClick={onClose}>
              Cancel
            </PalisadeButton>
            <PalisadeButton
              type="submit"
              variant="gold"
              size="sm"
              disabled={!joinInput.trim()}
            >
              <BronzeKeyIcon size={16} />
              Join Room
            </PalisadeButton>
          </Flex>
        </Stack>
      </PalisadePanel>
    </Flex>
  );
}
