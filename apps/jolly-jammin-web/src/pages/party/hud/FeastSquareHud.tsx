import { Box, Flex, Text } from '@chakra-ui/react';
import { useEffect, useRef, useState } from 'react';
import {
  CHARACTER_REGISTRY,
  DEFAULT_FEAST_MAP_ID,
  feastScaleForScore,
  getFeastMap,
  isCharacterId,
} from '@average.dev/jolly-jammin-shared';
import type { PlayerView } from '../../../state/partyStore';
import { CharacterAvatar } from '../../../ui/CharacterAvatar';
import { GameIcon } from '../../../ui/GameIcon';
import { HudLayout } from './HudLayout';
import { StatPill } from './StatPill';
import { formatTime } from './hudUtils';
import type { HudProps } from './types';

interface ScorePopup {
  id: number;
  delta: number;
  offsetX: number;
}

const POPUP_DURATION_MS = 950;
const MAX_POPUPS = 6;

const SCORE_KEYFRAMES = `
@keyframes feastScoreFloat {
  0% { opacity: 0; transform: translate(-50%, 10px) scale(0.75); }
  18% { opacity: 1; transform: translate(-50%, -8px) scale(1.16); }
  70% { opacity: 1; transform: translate(-50%, -36px) scale(1.0); }
  100% { opacity: 0; transform: translate(-50%, -58px) scale(0.92); }
}
@keyframes feastScorePop {
  0% { transform: scale(1); box-shadow: 0 4px 12px rgba(255, 195, 30, 0.25); }
  40% { transform: scale(1.14); box-shadow: 0 0 18px rgba(255, 205, 50, 0.85); }
  100% { transform: scale(1); box-shadow: 0 4px 12px rgba(255, 195, 30, 0.25); }
}
`;

export function sortFeastLeaderboard(players: readonly PlayerView[]): PlayerView[] {
  return [...players].sort((a, b) => {
    if (a.active !== b.active) return a.active ? -1 : 1;
    const sa = a.feast?.score ?? 0;
    const sb = b.feast?.score ?? 0;
    return sb - sa || a.joinOrder - b.joinOrder;
  });
}

function MiniStatusPill({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Flex
      align="center"
      gap="1"
      bg="rgba(255,255,255,0.88)"
      color="pine.900"
      borderRadius="full"
      px="2.5"
      py="0.5"
      fontSize="xs"
      fontWeight="700"
      whiteSpace="nowrap"
      boxShadow="sm"
      aria-label={label}
    >
      {children}
    </Flex>
  );
}

function LeaderboardRow({
  player,
  rank,
  isSelf,
}: {
  player: PlayerView;
  rank: number;
  isSelf: boolean;
}) {
  const score = player.feast?.score ?? 0;
  const scale = feastScaleForScore(score);
  const accent = isCharacterId(player.characterId)
    ? CHARACTER_REGISTRY[player.characterId].accent
    : '#9ab4cf';
  const showCrown = rank === 0 && player.active;

  return (
    <Flex
      align="center"
      gap="1.5"
      px="1.5"
      py="1"
      borderRadius="xl"
      bg={isSelf ? 'rgba(255, 201, 51, 0.24)' : 'transparent'}
      borderLeft="4px solid"
      style={{ borderLeftColor: accent }}
      opacity={player.active ? 1 : 0.6}
      data-testid="feast-leaderboard-row"
    >
      <Text fontSize="xs" fontWeight="900" color="pine.800" w="16px" textAlign="center">
        {showCrown ? <GameIcon name="crown" size={14} /> : rank + 1}
      </Text>
      <CharacterAvatar characterId={player.characterId} size={24} />
      <Box flex="1" minW="0">
        <Text fontSize="xs" fontWeight={isSelf ? '800' : '600'} color="pine.900" truncate>
          {player.name}
        </Text>
        <Text fontSize="10px" color="text.muted" lineHeight="1.1">
          {player.active ? `${score} pts · ${scale.toFixed(1)}×` : `${score} pts · Eaten`}
        </Text>
      </Box>
    </Flex>
  );
}

/**
 * Feast Square HUD (uses shared 3-zone `HudLayout`):
 * - top-left: tournament standings (when active) + "Most Points" scoreboard
 * - top-center: players remaining stacked neatly above the timer
 * - top-right: local points (with popups), size/tier, dash, star buff (below Pause on mobile)
 */
export function FeastSquareHud({ snapshot, tournamentCard }: HudProps) {
  const duration = getFeastMap(DEFAULT_FEAST_MAP_ID).matchDurationSeconds;
  const remaining = Math.max(0, duration - snapshot.roundSeconds);
  const self = snapshot.players.find((p) => p.sessionId === snapshot.selfSessionId);
  const selfFeast = self?.feast;
  const selfScore = selfFeast?.score ?? 0;
  const selfTier = selfFeast?.tier ?? 1;
  const selfScale = feastScaleForScore(selfScore);
  const dashCooldown = selfFeast?.dashCooldownLeft ?? 0;
  const buffLeft = selfFeast?.buffLeft ?? 0;
  const activeCount = snapshot.players.filter((p) => p.active).length;
  const sorted = sortFeastLeaderboard(snapshot.players);

  const prevRef = useRef({ sessionId: snapshot.selfSessionId, score: selfScore });
  const nextPopupIdRef = useRef(1);
  const [popups, setPopups] = useState<ScorePopup[]>([]);
  const [popKey, setPopKey] = useState(0);
  const [displayedScore, setDisplayedScore] = useState(selfScore);

  useEffect(() => {
    const prev = prevRef.current;
    if (prev.sessionId !== snapshot.selfSessionId || selfScore < prev.score) {
      prevRef.current = { sessionId: snapshot.selfSessionId, score: selfScore };
      setDisplayedScore(selfScore);
      setPopups([]);
      return undefined;
    }
    const delta = selfScore - prev.score;
    if (delta <= 0) return undefined;

    prevRef.current = { sessionId: snapshot.selfSessionId, score: selfScore };
    const id = nextPopupIdRef.current;
    nextPopupIdRef.current += 1;
    const offsetX = ((id % 3) - 1) * 10;
    setPopups((list) => [...list.slice(-(MAX_POPUPS - 1)), { id, delta, offsetX }]);
    setPopKey((k) => k + 1);

    const timer = setTimeout(() => {
      setPopups((list) => list.filter((p) => p.id !== id));
    }, POPUP_DURATION_MS);
    return () => clearTimeout(timer);
  }, [selfScore, snapshot.selfSessionId]);

  useEffect(() => {
    if (displayedScore === selfScore) return undefined;
    if (displayedScore > selfScore) {
      setDisplayedScore(selfScore);
      return undefined;
    }
    const step = Math.max(1, Math.ceil((selfScore - displayedScore) / 4));
    const timer = setTimeout(() => {
      setDisplayedScore((cur) => Math.min(selfScore, cur + step));
    }, 40);
    return () => clearTimeout(timer);
  }, [displayedScore, selfScore]);

  return (
    <>
      <style>{SCORE_KEYFRAMES}</style>
      <HudLayout
        topLeft={
          <>
            {tournamentCard}
            <Box
              w={{ base: '124px', md: '215px' }}
              bg="rgba(255,255,255,0.92)"
              borderRadius="2xl"
              boxShadow="card"
              p={{ base: '2', md: '2.5' }}
              data-testid="feast-scoreboard"
            >
              <Flex align="center" justify="space-between" mb="1.5" px="1" gap="1">
                <Text
                  fontSize="11px"
                  fontWeight="800"
                  color="pine.800"
                  textTransform="uppercase"
                  letterSpacing="0.04em"
                  truncate
                >
                  Most Points
                </Text>
              </Flex>
              <Flex direction="column" gap="1">
                {sorted.map((player, index) => (
                  <LeaderboardRow
                    key={player.sessionId}
                    player={player}
                    rank={index}
                    isSelf={player.sessionId === snapshot.selfSessionId}
                  />
                ))}
              </Flex>
            </Box>
          </>
        }
        topCenter={
          <>
            <Box data-testid="feast-players-left">
              <MiniStatusPill label="Players remaining">
                <GameIcon name="players" size={14} /> {activeCount} left
              </MiniStatusPill>
            </Box>
            <StatPill label="Time remaining">
              <GameIcon name="timer" size={16} /> {formatTime(remaining)}
            </StatPill>
          </>
        }
        topRight={
          <>
            <Box position="relative" pointerEvents="none">
              <Flex
                key={popKey}
                align="center"
                bg="linear-gradient(135deg, #fff8cc, #ffe169)"
                color="#5a3400"
                borderRadius="full"
                borderWidth="2px"
                borderColor="#e5a017"
                px={{ base: '2.5', md: '3' }}
                py={{ base: '1', md: '1.5' }}
                fontWeight="800"
                fontSize={{ base: 'xs', md: 'sm' }}
                whiteSpace="nowrap"
                aria-label={`Your points: ${selfScore}`}
                data-testid="feast-coin-pill"
                style={popKey > 0 ? { animation: 'feastScorePop 0.35s ease-out' } : undefined}
              >
                {displayedScore} pts
              </Flex>
              {popups.map((popup) => (
                <Box
                  key={popup.id}
                  position="absolute"
                  top="0"
                  left="50%"
                  px="2"
                  py="0.5"
                  borderRadius="full"
                  bg="rgba(255, 224, 92, 0.96)"
                  borderWidth="1.5px"
                  borderColor="#c97d06"
                  color="#5a3400"
                  fontWeight="900"
                  fontSize="sm"
                  lineHeight="1.15"
                  whiteSpace="nowrap"
                  boxShadow="0 2px 10px rgba(255, 196, 20, 0.65)"
                  pointerEvents="none"
                  data-testid="feast-coin-popup"
                  style={{
                    marginLeft: `${popup.offsetX}px`,
                    animation: `feastScoreFloat ${POPUP_DURATION_MS}ms ease-out forwards`,
                  }}
                >
                  +{popup.delta}
                </Box>
              ))}
            </Box>
            {self && !self.active ? (
              <MiniStatusPill label="Status">
                <GameIcon name="spectate" size={14} /> Spectating
              </MiniStatusPill>
            ) : (
              <MiniStatusPill label="Your size and tier">
                <GameIcon name="feast_square" size={14} /> {selfScale.toFixed(1)}× · Tier {selfTier}/4
              </MiniStatusPill>
            )}
            {self?.active ? (
              <MiniStatusPill label="Sugar Dash status">
                <GameIcon name="dash" size={14} />
                {dashCooldown > 0.05 ? `Dash ${dashCooldown.toFixed(1)}s` : 'Dash Ready'}
              </MiniStatusPill>
            ) : null}
            {buffLeft > 0.05 ? (
              <MiniStatusPill label="Golden Star active">
                <GameIcon name="star" size={14} /> Star {buffLeft.toFixed(1)}s
              </MiniStatusPill>
            ) : null}
          </>
        }
      />
    </>
  );
}
