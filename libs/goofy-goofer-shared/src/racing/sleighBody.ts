import { NEVER, createBody, type PlayerBody } from '../physics/body';

/** A sleigh is a PlayerBody (x, z, faceY, vx, vz) plus vehicle state. Times are sim seconds. */
export interface SleighBody extends PlayerBody {
  /** Forward speed along the heading (m/s, can be negative when reversing). */
  speed: number;
  /** -1 / 0 / 1: drift direction while drifting. */
  driftDir: number;
  driftCharge: number;
  driftHeld: boolean;
  boostUntil: number;
  boostPower: number;
  bellUntil: number;
  spinUntil: number;
  invincibleUntil: number;
  /** Last time a drift mini-turbo fired (the server turns this into an event). */
  driftBoostAt: number;
  trackIndex: number;
  /** Eased steering (-1..1) so keyboard turns feel smooth. */
  steer: number;
  /** Lingering sideways velocity from bumps (decays). */
  kickX: number;
  kickZ: number;
  bumpEventAt: number;
  offroad: boolean;
  /** Set for one step when the sleigh hit a snowbank/obstacle (for FX). */
  bumped: boolean;
}

export function createSleighBody(x = 0, y = 0, z = 0, faceY = 0): SleighBody {
  return {
    ...createBody(x, y, z, faceY),
    grounded: true,
    speed: 0,
    driftDir: 0,
    driftCharge: 0,
    driftHeld: false,
    boostUntil: NEVER,
    boostPower: 1,
    bellUntil: NEVER,
    spinUntil: NEVER,
    invincibleUntil: NEVER,
    driftBoostAt: NEVER,
    trackIndex: -1,
    steer: 0,
    kickX: 0,
    kickZ: 0,
    bumpEventAt: NEVER,
    offroad: false,
    bumped: false,
  };
}

export function isBoosting(body: SleighBody, now: number): boolean {
  return now < body.boostUntil;
}

export function isSpinning(body: SleighBody, now: number): boolean {
  return now < body.spinUntil;
}

export function isInvincible(body: SleighBody, now: number): boolean {
  return now < body.invincibleUntil || now < body.bellUntil || now < body.spinUntil;
}
