import { Box } from '@chakra-ui/react';
import { useMemo } from 'react';
import type { SeasonId } from '../season/season';

export interface SeasonalBackdropProps {
  /** Number of drifting seasonal particles. */
  count?: number;
  /** Active season driving particle style (defaults to winter snow). */
  season?: SeasonId;
}

interface Particle {
  id: number;
  left: number;
  size: number;
  duration: number;
  delay: number;
  drift: number;
  opacity: number;
}

/** Deterministic pseudo-random in [0, 1) so renders are pure and stable. */
function pseudo(seed: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

export function buildFlakes(count: number): Particle[] {
  return Array.from({ length: count }, (_, id) => ({
    id,
    left: pseudo(id + 1) * 100,
    size: 5 + pseudo(id + 11) * 8,
    duration: 9 + pseudo(id + 21) * 10,
    delay: -pseudo(id + 31) * 18,
    drift: (pseudo(id + 41) - 0.5) * 90,
    opacity: 0.55 + pseudo(id + 51) * 0.4,
  }));
}

/** Decorative CSS-only seasonal ambient particles (hidden under `prefers-reduced-motion`). */
export function SeasonalBackdrop({ count = 28, season = 'winter' }: SeasonalBackdropProps) {
  const particles = useMemo(() => buildFlakes(count), [count]);
  return (
    <Box
      className={`seasonal-layer seasonal-layer--${season}`}
      aria-hidden="true"
      data-testid="seasonal-backdrop"
      data-season={season}
    >
      {particles.map((p) => (
        <span
          key={p.id}
          className={`seasonal-particle seasonal-particle--${season}`}
          style={
            {
              left: `${p.left}%`,
              width: season === 'fall' ? p.size * 1.4 : p.size,
              height: season === 'spring' ? p.size * 0.72 : p.size,
              opacity: p.opacity,
              animationDuration: `${p.duration}s`,
              animationDelay: `${p.delay}s`,
              '--particle-drift': `${p.drift}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </Box>
  );
}
