import { Box } from '@chakra-ui/react';
import { motion, useReducedMotion } from 'framer-motion';
import { useMemo } from 'react';

const COLORS: readonly string[] = ['#D7263D', '#F5B731', '#2E8B57', '#3BA5DE', '#FFFFFF', '#FF8B9C'];

interface Piece {
  id: number;
  left: number;
  size: number;
  delay: number;
  duration: number;
  rotate: number;
  color: string;
  round: boolean;
}

function pseudo(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function buildConfetti(count: number): Piece[] {
  return Array.from({ length: count }, (_, id) => ({
    id,
    left: pseudo(id + 1) * 100,
    size: 8 + pseudo(id + 7) * 8,
    delay: pseudo(id + 13) * 2.5,
    duration: 3 + pseudo(id + 19) * 3,
    rotate: 360 + pseudo(id + 23) * 720,
    color: COLORS[id % COLORS.length],
    round: id % 3 === 0,
  }));
}

export interface ConfettiBurstProps {
  count?: number;
}

/** DOM/CSS confetti (framer-motion). Intentionally NOT a second WebGL canvas. */
export function ConfettiBurst({ count = 40 }: ConfettiBurstProps) {
  const reduce = useReducedMotion();
  const pieces = useMemo(() => buildConfetti(count), [count]);
  if (reduce) return null;
  return (
    <Box position="absolute" inset="0" overflow="hidden" pointerEvents="none" aria-hidden="true">
      {pieces.map((piece) => (
        <motion.span
          key={piece.id}
          initial={{ y: -40, rotate: 0, opacity: 1 }}
          animate={{ y: '105vh', rotate: piece.rotate, opacity: [1, 1, 0.8] }}
          transition={{ duration: piece.duration, delay: piece.delay, repeat: Infinity, ease: 'linear' }}
          style={{
            position: 'absolute',
            top: 0,
            left: `${piece.left}%`,
            width: piece.size,
            height: piece.round ? piece.size : piece.size * 0.5,
            borderRadius: piece.round ? '50%' : 2,
            background: piece.color,
          }}
        />
      ))}
    </Box>
  );
}
