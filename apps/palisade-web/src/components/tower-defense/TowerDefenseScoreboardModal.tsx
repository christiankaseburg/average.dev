import { Badge, Box, Flex, HStack, Stack, Text } from '@chakra-ui/react';
import { Clock, Coins, Shield, Skull, X } from 'lucide-react';
import type { TowerDefenseHudSnapshot } from '../../network/RoomBridge';
import type { ScoreboardInputMode } from '../../preferences/userSettingsStore';
import { formatMatchClock } from '../duel/DuelStatusHud';
import { Button, OrnateModalFrame } from '../ui';

export interface TowerDefenseScoreboardModalProps {
  isOpen: boolean;
  td: TowerDefenseHudSnapshot;
  localSessionId: string;
  inputMode?: ScoreboardInputMode;
  onChangeInputMode?: (mode: ScoreboardInputMode) => void;
  onClose: () => void;
}

/**
 * Tower Defense scoreboard styled identically to DuelScoreboardModal,
 * crossing out eliminated players' names (`line-through`) with their fall wave and cause.
 */
export function TowerDefenseScoreboardModal({
  isOpen,
  td,
  localSessionId,
  inputMode = 'hold',
  onChangeInputMode,
  onClose,
}: TowerDefenseScoreboardModalProps) {
  if (!isOpen) {
    return null;
  }

  const standings = [...td.players].sort((a, b) => {
    if (a.eliminated !== b.eliminated) {
      return a.eliminated ? 1 : -1;
    }
    if (a.eliminated && b.eliminated && b.eliminatedWave !== a.eliminatedWave) {
      return b.eliminatedWave - a.eliminatedWave;
    }
    if (b.kills !== a.kills) {
      return b.kills - a.kills;
    }
    return b.totalGoldEarned - a.totalGoldEarned;
  });

  return (
    <OrnateModalFrame
      ariaLabel="Tower Defense Scoreboard"
      maxW="720px"
      plaqueAs="h2"
      plaqueTitle="Tower Defense Standings"
      zIndex={56}
    >
      <Stack gap={4}>
        <Flex align="center" flexWrap="wrap" gap={2} justify="space-between">
          <HStack flexWrap="wrap" gap={2}>
            <Badge
              bg="rgba(242, 190, 84, 0.2)"
              borderRadius="full"
              color="#f3c978"
              fontSize="xs"
              fontWeight="800"
              px={2.5}
              py={1}
            >
              Wave {Math.max(1, td.waveNumber)}
            </Badge>
            <HStack color="#f0e4cd" fontSize="xs" fontWeight="700" gap={1.5}>
              <Clock aria-hidden="true" size={14} />
              <Text fontVariantNumeric="tabular-nums">
                Time: {formatMatchClock(td.matchElapsedSeconds)}
              </Text>
            </HStack>
          </HStack>

          <HStack flexWrap="wrap" gap={2}>
            {onChangeInputMode && (
              <HStack
                aria-label="Tab key scoreboard mode"
                bg="rgba(16, 13, 10, 0.72)"
                borderColor="rgba(196, 162, 108, 0.35)"
                borderRadius="md"
                borderWidth="1px"
                gap={1}
                px={1.5}
                py={1}
                role="group"
              >
                <Text color="#cbb896" fontSize="2xs" fontWeight="700" px={1}>
                  Tab:
                </Text>
                <Button
                  aria-pressed={inputMode === 'hold'}
                  minH="24px"
                  px={2}
                  size="xs"
                  type="button"
                  variant={inputMode === 'hold' ? 'gold' : 'stone'}
                  onClick={() => onChangeInputMode('hold')}
                >
                  Hold
                </Button>
                <Button
                  aria-pressed={inputMode === 'toggle'}
                  minH="24px"
                  px={2}
                  size="xs"
                  type="button"
                  variant={inputMode === 'toggle' ? 'gold' : 'stone'}
                  onClick={() => onChangeInputMode('toggle')}
                >
                  Toggle
                </Button>
              </HStack>
            )}
            <Button minH="32px" size="xs" type="button" variant="stone" onClick={onClose}>
              <X aria-hidden="true" size={14} />
              Close
            </Button>
          </HStack>
        </Flex>

        <Box
          className="palisade-table-wrapper"
          maxH="300px"
          overflowY="auto"
          overscrollBehavior="contain"
        >
          <table className="palisade-table palisade-table--dark">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Defender</th>
                <th scope="col">Status</th>
                <th scope="col">Citadel</th>
                <th scope="col">Gold</th>
                <th scope="col">Kills</th>
                <th scope="col">Built</th>
              </tr>
            </thead>
            <tbody>
              {standings.map((entry, idx) => {
                const isSelf = entry.sessionId === localSessionId;
                const causeLabel =
                  entry.eliminatedReason === 'base_destroyed'
                    ? 'Citadel Fell'
                    : 'Player Died';
                return (
                  <tr
                    key={entry.sessionId}
                    data-eliminated={entry.eliminated ? 'true' : undefined}
                    data-self={isSelf ? 'true' : undefined}
                    style={{ opacity: entry.eliminated ? 0.68 : 1 }}
                  >
                    <td data-label="Rank">{idx + 1}</td>
                    <th scope="row">
                      <HStack gap={2}>
                        <Box
                          bg={entry.color}
                          borderRadius="full"
                          flexShrink={0}
                          h="10px"
                          w="10px"
                        />
                        {entry.eliminated && (
                          <Skull aria-hidden="true" color="#f87171" size={13} />
                        )}
                        <Text
                          color={entry.eliminated ? '#fca5a5' : '#f8efe0'}
                          fontSize="xs"
                          fontWeight="700"
                          textDecoration={entry.eliminated ? 'line-through' : 'none'}
                        >
                          {entry.name}
                          {isSelf ? ' (You)' : ''}
                        </Text>
                      </HStack>
                    </th>
                    <td data-label="Status">
                      {entry.eliminated ? (
                        <Badge
                          bg="rgba(220, 38, 38, 0.22)"
                          borderColor="rgba(248, 113, 113, 0.45)"
                          borderRadius="full"
                          borderWidth="1px"
                          color="#fecaca"
                          fontSize="2xs"
                          px={2}
                          py={0.5}
                        >
                          W{entry.eliminatedWave} · {causeLabel}
                        </Badge>
                      ) : (
                        <Badge
                          bg="rgba(16, 185, 129, 0.2)"
                          borderColor="rgba(52, 211, 153, 0.45)"
                          borderRadius="full"
                          borderWidth="1px"
                          color="#a7f3d0"
                          fontSize="2xs"
                          px={2}
                          py={0.5}
                        >
                          Alive
                        </Badge>
                      )}
                    </td>
                    <td data-label="Citadel" style={{ fontVariantNumeric: 'tabular-nums' }}>
                      <HStack gap={1}>
                        <Shield aria-hidden="true" color={entry.color} size={12} />
                        <span>
                          {Math.round(entry.baseHp)}/{entry.baseMaxHp}
                        </span>
                      </HStack>
                    </td>
                    <td data-label="Gold" style={{ fontVariantNumeric: 'tabular-nums' }}>
                      <HStack color="#fbbf24" gap={1}>
                        <Coins aria-hidden="true" size={12} />
                        <span>{entry.gold}</span>
                      </HStack>
                    </td>
                    <td data-label="Kills" style={{ fontVariantNumeric: 'tabular-nums' }}>
                      {entry.kills}
                    </td>
                    <td data-label="Built" style={{ fontVariantNumeric: 'tabular-nums' }}>
                      {entry.structuresBuilt}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Box>
      </Stack>
    </OrnateModalFrame>
  );
}
