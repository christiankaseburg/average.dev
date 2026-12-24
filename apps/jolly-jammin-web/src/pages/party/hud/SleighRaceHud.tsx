import { Box, Flex } from '@chakra-ui/react';
import { angleDiff, headingAt, projectOnTrack } from '@average.dev/jolly-jammin-shared';
import { useEffect, useMemo, useState } from 'react';
import { getSleighTrackBundle } from '../../../game/minigames/sleigh-race/sleighWorld';
import { usePartyStoreInstance } from '../../../state/usePartyStore';
import { GameIcon } from '../../../ui/GameIcon';
import { HudLayout } from './HudLayout';
import { ItemSlot } from './ItemSlot';
import { SleighMinimap } from './SleighMinimap';
import { StatPill } from './StatPill';
import { formatTime } from './hudUtils';
import type { HudProps } from './types';

export function ordinal(n: number): string {
  if (n <= 0) return '–';
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

const PLACE_COLORS: Readonly<Record<number, string>> = {
  1: '#ffc933',
  2: '#c9d6e2',
  3: '#d89560',
};

const WRONG_WAY_SECONDS = 0.7;
const FINAL_LAP_BANNER_MS = 2800;

const KEYFRAMES = `
@keyframes sleighPop { 0% { transform: scale(0.6); } 60% { transform: scale(1.18); } 100% { transform: scale(1); } }
@keyframes sleighBanner { 0% { transform: translateY(-14px) scale(0.8); opacity: 0; } 15% { opacity: 1; transform: none; } 85% { opacity: 1; } 100% { opacity: 0; } }
`;

function useWrongWay(selfSessionId: string): boolean {
  const store = usePartyStoreInstance();
  const [wrong, setWrong] = useState(false);
  useEffect(() => {
    const { built } = getSleighTrackBundle();
    let raf = 0;
    let since = 0;
    let state = false;
    const tick = (now: number): void => {
      const sample = store.transforms.latest(`p:${selfSessionId}`);
      let reversed = false;
      if (sample && Math.hypot(sample.vx, sample.vz) > 2) {
        const proj = projectOnTrack(built, sample.x, sample.z);
        reversed = Math.abs(angleDiff(headingAt(built, proj.s), Math.atan2(sample.vx, sample.vz))) > 2.2;
      }
      if (!reversed) since = 0;
      else if (since === 0) since = now;
      const next = reversed && now - since > WRONG_WAY_SECONDS * 1000;
      if (next !== state) {
        state = next;
        setWrong(next);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [store, selfSessionId]);
  return wrong;
}

function Banner({ children, color }: { children: React.ReactNode; color: string }) {
  return (
    <Box
      position="absolute"
      top={{ base: '120px', md: '110px' }}
      left="50%"
      transform="translateX(-50%)"
      px="6"
      py="2"
      borderRadius="2xl"
      bg={color}
      color="white"
      fontWeight="900"
      fontSize={{ base: '2xl', md: '4xl' }}
      textShadow="0 2px 6px rgba(0,0,0,0.35)"
      boxShadow="card"
      whiteSpace="nowrap"
      style={{ animation: 'sleighBanner 2.8s ease-out forwards' }}
    >
      {children}
    </Box>
  );
}

export function SleighRaceHud({ snapshot, tournamentCard }: HudProps) {
  const { def } = getSleighTrackBundle();
  const self = snapshot.players.find((p) => p.sessionId === snapshot.selfSessionId);
  const racer = self?.racer ?? null;
  const place = racer?.place ?? 0;
  const lap = Math.max(1, racer?.lap ?? 1);
  const finished = (racer?.finishTime ?? 0) > 0;
  const wrongWay = useWrongWay(snapshot.selfSessionId);
  const [finalLapShown, setFinalLapShown] = useState(false);

  const isFinalLap = !finished && lap === def.laps && snapshot.phase === 'playing';
  useEffect(() => {
    if (!isFinalLap) return undefined;
    setFinalLapShown(true);
    const timer = setTimeout(() => setFinalLapShown(false), FINAL_LAP_BANNER_MS);
    return () => clearTimeout(timer);
  }, [isFinalLap]);

  const placeColor = PLACE_COLORS[place] ?? '#9ad7f5';
  const badgeStyle = useMemo(() => ({ animation: 'sleighPop 0.4s ease-out' }), []);

  return (
    <>
      <style>{KEYFRAMES}</style>
      <HudLayout
        topLeft={
          <>
            {tournamentCard}
            <Box
              key={place}
              bg={placeColor}
              color="pine.900"
              borderRadius="2xl"
              boxShadow="card"
              borderWidth="4px"
              borderColor="white"
              px={{ base: '3', md: '4' }}
              py="1"
              fontWeight="900"
              fontSize={{ base: '2xl', md: '4xl' }}
              lineHeight="1.1"
              style={badgeStyle}
              data-testid="place-badge"
            >
              {finished ? <GameIcon name="trophy" size={28} style={{ marginRight: 4 }} /> : null}
              {ordinal(place)}
            </Box>
          </>
        }
        topCenter={
          <Flex direction={{ base: 'column', sm: 'row' }} align="center" gap="1.5">
            <StatPill label="Lap">
              <GameIcon name="flag" size={16} /> Lap {Math.min(lap, def.laps)}/{def.laps}
            </StatPill>
            <StatPill label="Elapsed time">
              <GameIcon name="timer" size={16} /> {formatTime(snapshot.roundSeconds)}
            </StatPill>
          </Flex>
        }
        topRight={
          <>
            <SleighMinimap players={snapshot.players} selfSessionId={snapshot.selfSessionId} />
            <ItemSlot item={racer?.item ?? ''} charges={racer?.itemCharges ?? 0} />
          </>
        }
      >
        {finalLapShown ? <Banner color="#d7263d">FINAL LAP!</Banner> : null}
        {wrongWay && !finished ? (
          <Banner color="#e67e22">
            <GameIcon name="up" size={28} style={{ marginRight: 6 }} />
            WRONG WAY!
          </Banner>
        ) : null}
      </HudLayout>
    </>
  );
}
