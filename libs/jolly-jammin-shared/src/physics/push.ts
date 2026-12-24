import type { PlayerBody } from './body';
import {
  PLAYER_HEIGHT,
  PLAYER_RADIUS,
  PUSH_ANIM_SECONDS,
  PUSH_CONE_COS,
  PUSH_COOLDOWN,
  PUSH_IMPULSE,
  PUSH_POP,
  PUSH_RANGE,
  PUSH_STUN_SECONDS,
} from './constants';

export interface PushCandidate {
  id: string;
  body: PlayerBody;
}

export interface PushResult {
  /** True if the push action was performed (even when nobody was hit). */
  performed: boolean;
  hits: string[];
}

/**
 * Attempts a push by `attacker` against `targets`. Applies impulses to every target inside the
 * forward cone. Respects the push cooldown and does nothing while the attacker is disabled.
 */
export function resolvePush(
  attacker: PushCandidate,
  targets: readonly PushCandidate[],
  now: number,
  attackerDisabled: boolean
): PushResult {
  const body = attacker.body;
  if (attackerDisabled || now < body.pushCooldownUntil) {
    return { performed: false, hits: [] };
  }
  body.pushCooldownUntil = now + PUSH_COOLDOWN;
  body.pushAnimUntil = now + PUSH_ANIM_SECONDS;

  const fx = Math.sin(body.faceY);
  const fz = Math.cos(body.faceY);
  const hits: string[] = [];

  for (const target of targets) {
    if (target.id === attacker.id) continue;
    const dx = target.body.x - body.x;
    const dz = target.body.z - body.z;
    const dist = Math.hypot(dx, dz);
    if (dist > PUSH_RANGE + PLAYER_RADIUS || dist < 1e-4) continue;
    if (Math.abs(target.body.y - body.y) > PLAYER_HEIGHT) continue;
    const dot = (dx / dist) * fx + (dz / dist) * fz;
    if (dot < PUSH_CONE_COS) continue;

    target.body.vx = (dx / dist) * PUSH_IMPULSE;
    target.body.vz = (dz / dist) * PUSH_IMPULSE;
    target.body.vy = Math.max(target.body.vy, PUSH_POP);
    target.body.grounded = false;
    target.body.stunUntil = now + PUSH_STUN_SECONDS;
    hits.push(target.id);
  }

  return { performed: true, hits };
}
