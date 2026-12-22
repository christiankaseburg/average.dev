import { Box } from '@chakra-ui/react';
import { useMemo } from 'react';

export interface SnowBackdropProps {
  /** Number of flakes. Keep it small: they are cheap, but not free. */
  count?: number;
}

interface Flake {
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

export function buildFlakes(count: number): Flake[] {
  return Array.from({ length: count }, (_, id) => ({
    id,
    left: pseudo(id + 1) * 100,
    size: 4 + pseudo(id + 11) * 7,
    duration: 9 + pseudo(id + 21) * 10,
    delay: -pseudo(id + 31) * 18,
    drift: (pseudo(id + 41) - 0.5) * 80,
    opacity: 0.55 + pseudo(id + 51) * 0.4,
  }));
}

/** Decorative CSS-only falling snow. Hidden under `prefers-reduced-motion` (see styles.scss). */
export function SnowBackdrop({ count = 28 }: SnowBackdropProps) {
  const flakes = useMemo(() => buildFlakes(count), [count]);
  return (
    <Box className="snow-layer" aria-hidden="true" data-testid="snow-backdrop">
      {flakes.map((flake) => (
        <span
          key={flake.id}
          className="snowflake"
          style={
            {
              left: `${flake.left}%`,
              width: flake.size,
              height: flake.size,
              opacity: flake.opacity,
              animationDuration: `${flake.duration}s`,
              animationDelay: `${flake.delay}s`,
              '--snow-drift': `${flake.drift}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </Box>
  );
}
