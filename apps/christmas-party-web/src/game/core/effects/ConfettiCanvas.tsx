import { useEffect, useRef } from 'react';
import { CONFETTI_COLORS } from './confettiColors';

export interface ConfettiCanvasProps {
  /** Pieces to launch (default 160). */
  pieces?: number;
  /** Seconds before the burst stops spawning new pieces (default 4). */
  duration?: number;
}

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vr: number;
  color: string;
}

/**
 * Lightweight DOM confetti for result screens (a single 2D canvas overlay, no WebGL context).
 * Not part of the game canvas: use it from Chakra pages, e.g. `<ConfettiCanvas />` on the podium.
 */
export function ConfettiCanvas({ pieces = 160, duration = 4 }: ConfettiCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return undefined;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = (): void => {
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
    };
    resize();
    window.addEventListener('resize', resize);

    const list: Piece[] = [];
    const spawn = (): void => {
      const fromLeft = Math.random() < 0.5;
      list.push({
        x: (fromLeft ? 0.05 : 0.95) * canvas.width,
        y: canvas.height * 0.65,
        vx: (fromLeft ? 1 : -1) * (200 + Math.random() * 500) * dpr,
        vy: -(500 + Math.random() * 700) * dpr,
        size: (6 + Math.random() * 8) * dpr,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 12,
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      });
    };

    let raf = 0;
    let last = performance.now();
    let elapsed = 0;
    const tick = (nowMs: number): void => {
      const dt = Math.min(0.05, (nowMs - last) / 1000);
      last = nowMs;
      elapsed += dt;
      const spawnCount = elapsed < duration ? Math.ceil((pieces / duration) * dt) : 0;
      for (let i = 0; i < spawnCount; i += 1) spawn();

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = list.length - 1; i >= 0; i -= 1) {
        const p = list[i];
        p.vy += 900 * dpr * dt;
        p.vx *= 1 - 0.6 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        if (p.y > canvas.height + 40) {
          list.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      }
      if (elapsed < duration || list.length > 0) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [pieces, duration]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 20 }}
    />
  );
}
