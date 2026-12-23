import { Box } from '@chakra-ui/react';
import { CHARACTER_REGISTRY, isCharacterId } from '@average.dev/christmas-party-shared';
import { useEffect, useMemo, useRef } from 'react';
import { getSleighTrackBundle } from '../../../game/minigames/sleigh-race/sleighWorld';
import type { PlayerView } from '../../../state/partyStore';
import { usePartyStoreInstance } from '../../../state/usePartyStore';
import { createMinimapProjection } from './minimapProjection';

const MAP_SIZE = 176;
const FALLBACK_COLOR = '#A9BDCF';

function accentOf(player: PlayerView): string {
  return isCharacterId(player.characterId) ? CHARACTER_REGISTRY[player.characterId].accent : FALLBACK_COLOR;
}

export interface SleighMinimapProps {
  players: readonly PlayerView[];
  selfSessionId: string;
}

/**
 * Live minimap: the track outline with a dot per racer. Dots are moved straight on the SVG
 * elements from a rAF loop that reads the transform buffer, so there are no React renders per frame.
 */
export function SleighMinimap({ players, selfSessionId }: SleighMinimapProps) {
  const store = usePartyStoreInstance();
  const projection = useMemo(() => createMinimapProjection(getSleighTrackBundle().built, MAP_SIZE), []);
  const dots = useRef(new Map<string, SVGGElement>());

  useEffect(() => {
    let raf = 0;
    const tick = (): void => {
      dots.current.forEach((el, id) => {
        const sample = store.transforms.latest(`p:${id}`);
        if (!sample) {
          el.setAttribute('visibility', 'hidden');
          return;
        }
        const [x, y] = projection.project(sample.x, sample.z);
        el.setAttribute('visibility', 'visible');
        el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [store, projection]);

  const { start } = projection;
  const ordered = [...players].sort((a, b) => Number(a.sessionId === selfSessionId) - Number(b.sessionId === selfSessionId));
  return (
    <Box
      bg="rgba(255,255,255,0.82)"
      borderRadius="2xl"
      boxShadow="card"
      p="1.5"
      w={{ base: '136px', md: `${MAP_SIZE + 12}px` }}
      data-testid="sleigh-minimap"
      aria-label="Track minimap"
    >
      <svg viewBox={`0 0 ${MAP_SIZE} ${MAP_SIZE}`} width="100%" role="img">
        <path d={projection.path} fill="none" stroke="#d7263d" strokeWidth={15} strokeLinejoin="round" />
        <path d={projection.path} fill="none" stroke="#ffffff" strokeWidth={10} strokeLinejoin="round" />
        <path d={projection.path} fill="none" stroke="#dcecf8" strokeWidth={1.6} strokeDasharray="4 5" />
        <g transform={`translate(${start.x.toFixed(1)} ${start.y.toFixed(1)}) rotate(${start.angleDeg.toFixed(1)})`}>
          <rect x={-2.2} y={-9} width={4.4} height={18} fill="#22303f" />
          <rect x={-2.2} y={-9} width={4.4} height={4.5} fill="#ffffff" />
          <rect x={-2.2} y={0} width={4.4} height={4.5} fill="#ffffff" />
        </g>
        {ordered.map((player) => {
          const self = player.sessionId === selfSessionId;
          return (
            <g
              key={player.sessionId}
              ref={(el) => {
                if (el) dots.current.set(player.sessionId, el);
                else dots.current.delete(player.sessionId);
              }}
              visibility="hidden"
              data-testid="minimap-dot"
            >
              {self ? <circle r={13} fill={accentOf(player)} opacity={0.3} /> : null}
              <circle r={self ? 8.5 : 6.5} fill={accentOf(player)} stroke="#ffffff" strokeWidth={self ? 3 : 2.2} />
            </g>
          );
        })}
      </svg>
    </Box>
  );
}
