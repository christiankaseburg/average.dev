/** All Sleigh Race tuning lives here so server, prediction and tests agree. */
export const SLEIGH = {
  radius: 1.1,
  topSpeed: 17,
  reverseSpeed: 5,
  accel: 14,
  brake: 26,
  coastDecel: 6,
  /** Radians per second at full steering. */
  turnRate: 2.2,
  /** Below this speed (m/s) steering is scaled down so you cannot spin on the spot. */
  minSteerSpeed: 2,
  offroadFactor: 0.55,
  /** How quickly velocity follows the heading (higher = grippier). */
  grip: 8,
  driftGrip: 3.1,
  driftTurnMul: 1,
  /** Neutral drift turn ratio (0.58 => smooth sweeping arc). */
  driftTurnBase: 0.58,
  /** Steering modulation during drift (steer * driftDir => 0.18 wide .. 0.98 tight). */
  driftTurnSteer: 0.4,
  /** Minimum |moveX| required to lock into a drift when Drift is held. */
  driftSteerStartThreshold: 0.15,
  /** Lateral velocity slide angle (radians) while drifting. */
  driftSlideAngle: 0.28,
  driftMinSpeedFactor: 0.45,
  /** Seconds of drifting for the rails/sparks to turn electric blue (charged). */
  driftChargeSeconds: 0.85,
  /** Drift charge rate bonus when steering into the turn (and minimum while counter-steering). */
  driftChargeTightBonus: 0.25,
  driftChargeMinRate: 0.65,
  driftBoostSeconds: 0.8,
  driftBoostPower: 1.3,
  boostAccelMul: 3,
  bellSpeedMul: 1.25,
  spinSeconds: 1.1,
  spinInvincibleSeconds: 1.5,
  /** Speed multiplier retained after hitting a snowbank or obstacle. */
  bumpSpeedKeep: 0.6,
  /** Steering input is eased: units of full lock per second when turning in / returning to centre. */
  steerRiseRate: 6.5,
  steerReturnRate: 10,
  /** Fraction of turn rate lost at top speed (steadier at speed). */
  highSpeedTurnLoss: 0.2,
  /** Once drifting, it holds until speed falls under this fraction of top speed. */
  driftHoldSpeedFactor: 0.3,
  /** Braking (S / down) in a drift tightens the arc by this much and bleeds speed gently. */
  driftBrakeTighten: 0.22,
  driftBrakeDecelMul: 0.4,
  driftBrakeSpeedFactor: 0.55,
} as const;

/** Sleigh-vs-sleigh bounce (Mario-Kart style). */
export const BUMP = {
  restitution: 0.9,
  /** Share of the impulse that becomes a lingering sideways kick. */
  kickFactor: 0.6,
  maxKick: 9,
  /** Exponential decay rate of the kick (per second). */
  kickDecay: 5,
  /** Minimum closing speed (m/s) that counts as a bump for events. */
  minImpact: 1.5,
  /** Seconds before the same sleigh can emit another bump event. */
  eventCooldown: 0.25,
  /** The Golden Bell makes you this many times heavier. */
  bellMass: 3,
} as const;

export const ITEMS = {
  rollSeconds: 1.2,
  boxRespawnSeconds: 2.5,
  boxPickupRadius: 1.8,
  turboSeconds: 1.6,
  turboPower: 1.45,
  padSeconds: 1.2,
  padPower: 1.45,
  padRadius: 2.6,
  trapDropBehind: 2.5,
  trapLifeSeconds: 30,
  trapMaxPerPlayer: 2,
  trapRadius: 0.9,
  snowballSpeed: 30,
  snowballLifeSeconds: 3,
  snowballRadius: 0.6,
  snowballTurnRate: 2.5,
  shieldSeconds: 12,
  bellSeconds: 6,
  bellBumpRadius: 2.7,
  maxSpinHitsPerSecond: 1,
} as const;

export const RACE = {
  /** Seconds remaining after the first finisher before the round ends. */
  finishGraceSeconds: 20,
  matchCapSeconds: 240,
  /** Radius of the forgiving checkpoints in `track.ts` sectors. */
  sectorCount: 4,
} as const;

/** Downhill Sleigh tuning (shared by server, client prediction and tests). */
export const DOWNHILL = {
  radius: 1.0,
  baseSpeed: 16,
  tuckSpeed: 23.5,
  brakeSpeed: 9,
  accel: 12,
  tuckAccel: 24,
  tuckTurnMul: 0.85,
  brakeDecel: 18,
  coastDecel: 6,
  turnRate: 2.3,
  minSteerSpeed: 2,
  grip: 7.5,
  airSteerFactor: 0.35,
  offroadFactor: 0.6,
  highSpeedTurnLoss: 0.2,
  steerRiseRate: 6.5,
  steerReturnRate: 10,
  gravity: 26,
  hopVy: 7.5,
  rampJumpBonusVy: 3.5,
  rampBoostSeconds: 0.9,
  rampBoostPower: 1.28,
  bumpSpeedKeep: 0.6,
  maxHeadingAngleFromTrack: 1.35,
  finishGraceSeconds: 20,
  matchCapSeconds: 180,
} as const;
