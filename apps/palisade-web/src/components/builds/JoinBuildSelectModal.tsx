import { useState } from 'react';
import { Box, HStack, Input, Stack, Text, chakra } from '@chakra-ui/react';
import {
  DEFAULT_FALLBACK_REGULAR_BUILD,
  toPlayerBuildPayload,
  type PlayerBuild,
  type PlayerBuildPayload,
} from '@average.dev/palisade-shared';
import { Button, PageLayout, Panel } from '../ui';
import { BuildSelectorCards } from './BuildSelectorCards';

export interface JoinBuildSelectModalProps {
  roomId: string;
  initialPlayerName: string;
  builds: readonly PlayerBuild[];
  defaultBuildId: string;
  onConfirm: (playerName: string, build: PlayerBuildPayload) => void;
  onCancel: () => void;
}

/**
 * Pre-join build picker shown when entering a room directly via invite link or code,
 * ensuring the chosen build & appearance sync immediately with everyone in the room.
 */
export function JoinBuildSelectModal({
  roomId,
  initialPlayerName,
  builds,
  defaultBuildId,
  onConfirm,
  onCancel,
}: JoinBuildSelectModalProps) {
  const effectiveBuilds =
    builds.length > 0 ? builds : [DEFAULT_FALLBACK_REGULAR_BUILD];
  const initialBuild =
    effectiveBuilds.find((b) => b.id === defaultBuildId) ?? effectiveBuilds[0];

  const [playerName, setPlayerName] = useState(initialPlayerName);
  const [selectedBuild, setSelectedBuild] = useState<PlayerBuild>(initialBuild);

  return (
    <PageLayout
      backLabel="Back to Games"
      contentMaxW="680px"
      scrimOpacity={0.3}
      showThemeToggle={true}
      subtitle="Join Match"
      withBackdrop={true}
      onBack={onCancel}
    >
      <FlexCenterBox>
        <Panel
          cornerStyle="meander"
          p={{ base: 4, md: 6 }}
          showLaurels={true}
          title="Select Your Build"
          variant="stone"
          w="full"
        >
          <Stack gap={5}>
            <Text color="var(--palisade-text-muted)" fontSize="sm" textAlign="center">
              Joining room <code>{roomId}</code>. Pick your name and build so other
              players see your gear, appearance, and loadout.
            </Text>

            <Box>
              <chakra.label
                color="var(--palisade-text)"
                display="block"
                fontSize="xs"
                fontWeight="700"
                htmlFor="join-player-name"
                letterSpacing="0.1em"
                mb={1.5}
                textTransform="uppercase"
              >
                Display Name
              </chakra.label>
              <Input
                bg="var(--palisade-input-bg)"
                borderColor="var(--palisade-input-border)"
                borderWidth="1.5px"
                color="var(--palisade-text)"
                id="join-player-name"
                maxLength={24}
                minH="44px"
                placeholder="Settler"
                value={playerName}
                onChange={(event) => setPlayerName(event.target.value)}
              />
            </Box>

            <BuildSelectorCards
              builds={effectiveBuilds}
              defaultBuildId={defaultBuildId}
              selectedBuildId={selectedBuild.id}
              onSelectBuild={setSelectedBuild}
            />

            <HStack gap={3} justify="flex-end">
              <Button size="md" variant="stone" onClick={onCancel}>
                Cancel
              </Button>
              <Button
                size="lg"
                variant="gold"
                onClick={() =>
                  onConfirm(playerName.trim(), toPlayerBuildPayload(selectedBuild))
                }
              >
                Join Game
              </Button>
            </HStack>
          </Stack>
        </Panel>
      </FlexCenterBox>
    </PageLayout>
  );
}

function FlexCenterBox({ children }: { children: React.ReactNode }) {
  return (
    <Box
      alignItems="center"
      display="flex"
      flex="1"
      justifyContent="center"
      pb={4}
      pt={6}
      w="full"
    >
      {children}
    </Box>
  );
}
