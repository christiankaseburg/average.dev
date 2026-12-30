import { Badge, Box, Flex, HStack, Stack, Text } from '@chakra-ui/react';
import { Clock, Crown, Flame, X } from 'lucide-react';
import type { PlayerBoxSnapshot } from '@average.dev/palisade-shared';
import type { DuelHudSnapshot, DuelPlayerStatsSnapshot } from '../../network/RoomBridge';
import type { ScoreboardInputMode } from '../../preferences/userSettingsStore';
import { Button, OrnateModalFrame, SwordGladiusIcon } from '../ui';
import { formatMatchClock } from './DuelStatusHud';

export interface DuelScoreboardModalProps {
  isOpen: boolean;
  duel: DuelHudSnapshot;
  players: readonly PlayerBoxSnapshot[];
  localSessionId: string;
  inputMode?: ScoreboardInputMode;
  onChangeInputMode?: (mode: ScoreboardInputMode) => void;
  onClose: () => void;
}

/**
 * Themed King of the Hill Duel Scoreboard with high-contrast dark rows,
 * metallic Gold highlight for the current King and Silver highlight for the Challenger,
 * plus an inline Hold/Toggle Tab mode switch.
 */
export function DuelScoreboardModal({
  isOpen,
  duel,
  players,
  localSessionId,
  inputMode = 'hold',
  onChangeInputMode,
  onClose,
}: DuelScoreboardModalProps) {
  if (!isOpen) {
    return null;
  }

  const playersById = new Map<string, PlayerBoxSnapshot>();
  for (const p of players) {
    playersById.set(p.sessionId, p);
  }

  const king = playersById.get(duel.kingSessionId);
  const challenger = playersById.get(duel.challengerSessionId);
  const statsById = new Map<string, DuelPlayerStatsSnapshot>();
  for (const entry of duel.stats) {
    statsById.set(entry.sessionId, entry);
  }
  for (const p of players) {
    if (!statsById.has(p.sessionId)) {
      statsById.set(p.sessionId, {
        sessionId: p.sessionId,
        name: p.name,
        wins: 0,
        losses: 0,
        streak: 0,
        bestStreak: 0,
        ringOuts: 0,
      });
    }
  }

  const standings = Array.from(statsById.values()).sort((a, b) => {
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.bestStreak !== a.bestStreak) return b.bestStreak - a.bestStreak;
    if (b.ringOuts !== a.ringOuts) return b.ringOuts - a.ringOuts;
    return a.losses - b.losses;
  });

  const resolveStatusLabel = (sessionId: string): string => {
    if (sessionId === duel.kingSessionId) return 'King';
    if (sessionId === duel.challengerSessionId) return 'Challenger';
    const queueIdx = duel.queueOrder.indexOf(sessionId);
    if (queueIdx >= 0) return `Queue #${queueIdx + 1}`;
    return playersById.has(sessionId) ? 'Ready' : 'Left';
  };

  return (
    <OrnateModalFrame
      ariaLabel="Duel Scoreboard"
      maxW="700px"
      plaqueAs="h2"
      plaqueTitle="Duel Scoreboard"
      zIndex={56}
    >
      <Stack gap={4}>
        {/* Header meta bar */}
        <Flex align="center" justify="space-between" gap={2} flexWrap="wrap">
          <HStack gap={2} flexWrap="wrap">
            <Badge
              bg="rgba(242, 190, 84, 0.2)"
              color="#f3c978"
              px={2.5}
              py={1}
              borderRadius="full"
              fontSize="xs"
              fontWeight="800"
            >
              {duel.boutNumber > 0 ? `Bout #${duel.boutNumber}` : 'Pre-Bout'}
            </Badge>
            <HStack gap={1.5} color="#f0e4cd" fontSize="xs" fontWeight="700">
              <Clock size={14} aria-hidden="true" />
              <Text fontVariantNumeric="tabular-nums">
                Match Time: {formatMatchClock(duel.matchElapsedSeconds)}
              </Text>
            </HStack>
          </HStack>

          <HStack gap={2} flexWrap="wrap">
            {onChangeInputMode && (
              <HStack
                bg="rgba(16, 13, 10, 0.72)"
                borderWidth="1px"
                borderColor="rgba(196, 162, 108, 0.35)"
                borderRadius="md"
                gap={1}
                px={1.5}
                py={1}
                role="group"
                aria-label="Tab key scoreboard mode"
              >
                <Text fontSize="2xs" fontWeight="700" color="#cbb896" px={1}>
                  Tab:
                </Text>
                <Button
                  type="button"
                  size="xs"
                  minH="24px"
                  px={2}
                  aria-pressed={inputMode === 'hold'}
                  variant={inputMode === 'hold' ? 'gold' : 'stone'}
                  onClick={() => onChangeInputMode('hold')}
                >
                  Hold
                </Button>
                <Button
                  type="button"
                  size="xs"
                  minH="24px"
                  px={2}
                  aria-pressed={inputMode === 'toggle'}
                  variant={inputMode === 'toggle' ? 'gold' : 'stone'}
                  onClick={() => onChangeInputMode('toggle')}
                >
                  Toggle
                </Button>
              </HStack>
            )}

            <Button type="button" variant="stone" size="xs" minH="32px" onClick={onClose}>
              <X size={14} aria-hidden="true" />
              Close
            </Button>
          </HStack>
        </Flex>

        {/* Active Matchup Card: Gold King vs Silver Challenger */}
        <Flex
          align="stretch"
          justify="space-between"
          gap={3}
          direction={{ base: 'column', sm: 'row' }}
        >
          {/* Gold King Card */}
          <Stack
            gap={0.5}
            flex="1"
            minW={0}
            px={4}
            py={3}
            borderRadius="lg"
            bg="linear-gradient(135deg, rgba(168, 118, 24, 0.34) 0%, rgba(26, 20, 13, 0.92) 100%)"
            borderWidth="2px"
            borderColor="#f2be54"
            boxShadow="0 0 18px rgba(242, 190, 84, 0.28)"
          >
            <HStack gap={1.5} color="#f2be54">
              <Crown size={15} aria-hidden="true" />
              <Text fontSize="2xs" fontWeight="800" textTransform="uppercase" letterSpacing="0.1em">
                King of the Hill
              </Text>
            </HStack>
            <Text fontSize="md" fontWeight="800" color="#fff3d6" truncate>
              {king?.name ?? 'Awaiting King'}
            </Text>
            <Text fontSize="2xs" color="#e8cfa0" fontVariantNumeric="tabular-nums">
              {king ? `${king.hp} / ${king.maxHp} HP` : '—'}
            </Text>
          </Stack>

          <Flex align="center" justify="center" color="#f2be54" flexShrink={0} px={1}>
            <SwordGladiusIcon size={24} />
          </Flex>

          {/* Silver Challenger Card */}
          <Stack
            gap={0.5}
            flex="1"
            minW={0}
            align={{ base: 'flex-start', sm: 'flex-end' }}
            px={4}
            py={3}
            borderRadius="lg"
            bg="linear-gradient(225deg, rgba(148, 163, 184, 0.28) 0%, rgba(20, 22, 28, 0.92) 100%)"
            borderWidth="2px"
            borderColor="#cbd5e1"
            boxShadow="0 0 16px rgba(203, 213, 225, 0.24)"
          >
            <Text
              fontSize="2xs"
              fontWeight="800"
              textTransform="uppercase"
              letterSpacing="0.1em"
              color="#e2e8f0"
            >
              Challenger
            </Text>
            <Text fontSize="md" fontWeight="800" color="#f8fafc" truncate maxW="full">
              {challenger?.name ?? 'Awaiting Challenger'}
            </Text>
            <Text fontSize="2xs" color="#cbd5e1" fontVariantNumeric="tabular-nums">
              {challenger ? `${challenger.hp} / ${challenger.maxHp} HP` : 'Solo Free-Roam'}
            </Text>
          </Stack>
        </Flex>

        {/* Queue Chips */}
        {duel.queueOrder.length > 0 && (
          <HStack gap={1.5} flexWrap="wrap" align="center">
            <Text fontSize="2xs" fontWeight="800" color="#d4c2a3" textTransform="uppercase">
              Up Next:
            </Text>
            {duel.queueOrder.map((id, idx) => (
              <Badge
                key={id}
                bg="rgba(255, 255, 255, 0.08)"
                borderWidth="1px"
                borderColor="rgba(217, 173, 102, 0.35)"
                color="#f4ead8"
                px={2}
                py={0.5}
                borderRadius="full"
                fontSize="2xs"
              >
                {idx + 1}. {playersById.get(id)?.name ?? 'Fighter'}
              </Badge>
            ))}
          </HStack>
        )}

        {/* Standings Table */}
        <Box
          className="palisade-table-wrapper"
          maxH="280px"
          overflowY="auto"
          overscrollBehavior="contain"
        >
          <table className="palisade-table palisade-table--dark">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Fighter</th>
                <th scope="col">Role</th>
                <th scope="col">W</th>
                <th scope="col">L</th>
                <th scope="col">Streak</th>
                <th scope="col">Best</th>
                <th scope="col">Ring-Outs</th>
              </tr>
            </thead>
            <tbody>
              {standings.map((entry, idx) => {
                const isSelf = entry.sessionId === localSessionId;
                const role = resolveStatusLabel(entry.sessionId);
                const roleAttr =
                  role === 'King' ? 'king' : role === 'Challenger' ? 'challenger' : undefined;
                return (
                  <tr
                    key={entry.sessionId}
                    data-role={roleAttr}
                    data-self={isSelf ? 'true' : undefined}
                  >
                    <td data-label="Rank">{idx + 1}</td>
                    <th scope="row">
                      <HStack gap={1.5}>
                        {role === 'King' && (
                          <Crown size={13} color="#f2be54" aria-hidden="true" />
                        )}
                        <Text fontSize="xs" fontWeight="700" color="#f8efe0">
                          {entry.name}
                          {isSelf ? ' (You)' : ''}
                        </Text>
                      </HStack>
                    </th>
                    <td data-label="Role">
                      <Badge
                        bg={
                          role === 'King'
                            ? 'rgba(242, 190, 84, 0.24)'
                            : role === 'Challenger'
                              ? 'rgba(203, 213, 225, 0.2)'
                              : 'rgba(148, 163, 184, 0.14)'
                        }
                        borderWidth="1px"
                        borderColor={
                          role === 'King'
                            ? '#f2be54'
                            : role === 'Challenger'
                              ? '#cbd5e1'
                              : 'transparent'
                        }
                        color={
                          role === 'King'
                            ? '#fde68a'
                            : role === 'Challenger'
                              ? '#f1f5f9'
                              : '#cbd5e1'
                        }
                        px={2}
                        py={0.5}
                        borderRadius="full"
                        fontSize="2xs"
                        fontWeight="700"
                      >
                        {role}
                      </Badge>
                    </td>
                    <td data-label="Wins" style={{ fontVariantNumeric: 'tabular-nums' }}>{entry.wins}</td>
                    <td data-label="Losses" style={{ fontVariantNumeric: 'tabular-nums' }}>{entry.losses}</td>
                    <td data-label="Streak" style={{ fontVariantNumeric: 'tabular-nums' }}>
                      <HStack gap={0.5}>
                        {entry.streak >= 2 && (
                          <Flame size={12} color="#f59e0b" aria-hidden="true" />
                        )}
                        <span>{entry.streak}</span>
                      </HStack>
                    </td>
                    <td data-label="Best" style={{ fontVariantNumeric: 'tabular-nums' }}>{entry.bestStreak}</td>
                    <td data-label="Ring-Outs" style={{ fontVariantNumeric: 'tabular-nums' }}>{entry.ringOuts}</td>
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
