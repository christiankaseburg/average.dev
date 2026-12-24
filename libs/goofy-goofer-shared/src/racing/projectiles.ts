import { ITEMS, SLEIGH } from './constants';
import { downhillHeadingAt, projectOnDownhill, type BuiltDownhillTrack } from './downhillTrack';
import type { SleighBody } from './sleighBody';
import { angleDiff, projectOnTrack, headingAt, type BuiltTrack } from './track';

export interface Snowball {
  id: string;
  ownerId: string;
  x: number;
  y?: number;
  z: number;
  heading: number;
  age: number;
  trackIndex: number;
}

export function createSnowball(id: string, ownerId: string, body: SleighBody): Snowball {
  return {
    id,
    ownerId,
    x: body.x + Math.sin(body.faceY) * (SLEIGH.radius + 0.8),
    y: body.y,
    z: body.z + Math.cos(body.faceY) * (SLEIGH.radius + 0.8),
    heading: body.faceY,
    age: 0,
    trackIndex: body.trackIndex,
  };
}

/** Moves a snowball forward, gently steering with the track so it rounds bends. */
export function stepSnowball(ball: Snowball, track: BuiltTrack, dt: number): void {
  const proj = projectOnTrack(track, ball.x, ball.z, ball.trackIndex);
  ball.trackIndex = proj.index;
  const desired = headingAt(track, proj.s);
  const diff = angleDiff(ball.heading, desired);
  const maxTurn = ITEMS.snowballTurnRate * dt;
  ball.heading += Math.max(-maxTurn, Math.min(maxTurn, diff));
  ball.x += Math.sin(ball.heading) * ITEMS.snowballSpeed * dt;
  ball.z += Math.cos(ball.heading) * ITEMS.snowballSpeed * dt;
  ball.age += dt;
}

/** Moves a snowball down an open downhill track, hugging the mountain elevation. */
export function stepDownhillSnowball(ball: Snowball, track: BuiltDownhillTrack, dt: number): void {
  const proj = projectOnDownhill(track, ball.x, ball.z, ball.trackIndex);
  ball.trackIndex = proj.index;
  const desired = downhillHeadingAt(track, proj.s);
  const diff = angleDiff(ball.heading, desired);
  const maxTurn = ITEMS.snowballTurnRate * dt;
  ball.heading += Math.max(-maxTurn, Math.min(maxTurn, diff));
  ball.x += Math.sin(ball.heading) * ITEMS.snowballSpeed * dt;
  ball.z += Math.cos(ball.heading) * ITEMS.snowballSpeed * dt;
  ball.y = projectOnDownhill(track, ball.x, ball.z, ball.trackIndex).y;
  ball.age += dt;
}

export function circleHitsSleigh(x: number, z: number, radius: number, body: { x: number; z: number }): boolean {
  return Math.hypot(body.x - x, body.z - z) < radius + SLEIGH.radius;
}
