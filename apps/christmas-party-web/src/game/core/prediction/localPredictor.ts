import {
  NEVER,
  SIM_DT,
  angleDiff,
  WALK_MOVEMENT,
  type Collider,
  type FeastPlayerSnapshot,
  type MoveInput,
  type MovementModel,
  type PlayerAnimState,
  type PlayerBody,
  type RacerSnapshot,
} from '@average.dev/christmas-party-shared';

/** The newest server sample for the local player (a subset of `TransformSample`). */
export interface ServerSample {
  t: number;
  x: number;
  y: number;
  z: number;
  rotY: number;
  vx: number;
  vz: number;
  anim: PlayerAnimState | '';
  active: boolean;
  lastInputSeq: number;
  racer?: RacerSnapshot;
  feast?: FeastPlayerSnapshot;
}

export interface PredictedInput extends MoveInput {
  /** Sequence number of the input frame the server will echo back as `lastInputSeq`. */
  seq: number;
}

export interface PredictedPose {
  x: number;
  y: number;
  z: number;
  rotY: number;
  vx: number;
  vz: number;
  grounded: boolean;
}

export const RECONCILE_CONFIG = {
  /** Errors below this are smoothed away slowly. */
  smoothMax: 0.3,
  /** Errors above this are snapped instantly. */
  hardSnap: 1.5,
  smoothRateSmall: 9,
  smoothRateMedium: 18,
  /** Errors smaller than this are ignored entirely (float noise). */
  deadband: 0.002,
} as const;

/** Server animations during which the client follows the server instead of predicting. */
const FOLLOW_ANIMS: ReadonlySet<string> = new Set([
  'knocked',
  'getup',
  'eliminated',
  'celebrate',
  'sad',
]);

export function shouldPredict(sample: Pick<ServerSample, 'anim' | 'active'>, paused: boolean): boolean {
  return !paused && sample.active && !FOLLOW_ANIMS.has(sample.anim);
}

interface HistoryEntry {
  seq: number;
  moveX: number;
  moveZ: number;
  jump: boolean;
  now: number;
}

const HISTORY_CAPACITY = 120;
const MIN_SAMPLE_GAP = 1e-4;
const MAX_VY_SAMPLE_GAP = 0.25;

/**
 * Client-side prediction for the local player.
 *
 * Pure (no three.js / React): it advances a `PlayerBody` with the SAME `stepPlayer` the server
 * uses, against the same colliders. Every step is tagged with the input sequence number; when a
 * server sample arrives, acknowledged steps are dropped, the body snaps to the server state and
 * the unacknowledged steps are replayed. The visual difference is absorbed by a decaying offset
 * (small errors) or snapped (large errors).
 *
 * The predictor owns its simulation clock (`now`), which only ever increases.
 */
export class LocalPredictor {
  readonly body: PlayerBody;
  /** Simulation clock in seconds, monotonic. Passed to `stepPlayer` as `now`. */
  now = 0;
  /** True while the body is following the server (not predicting). */
  following = true;
  /** Last reconcile error magnitude (metres), for debugging/tests. */
  lastError = 0;
  hasSample = false;

  private colliders: readonly Collider[];
  private prevX = 0;
  private prevY = 0;
  private prevZ = 0;
  private offX = 0;
  private offY = 0;
  private offZ = 0;
  private prevFace = 0;
  private offFace = 0;
  private smoothRate: number = RECONCILE_CONFIG.smoothRateSmall;
  private lastSampleT = Number.NEGATIVE_INFINITY;
  private lastSampleY = 0;
  private readonly history: HistoryEntry[] = [];
  private historyStart = 0;
  private historySize = 0;

  constructor(
    colliders: readonly Collider[],
    readonly movement: MovementModel = WALK_MOVEMENT,
  ) {
    this.body = movement.createBody(0, 0, 0, 0);
    this.colliders = colliders;
    for (let i = 0; i < HISTORY_CAPACITY; i += 1) {
      this.history.push({ seq: 0, moveX: 0, moveZ: 0, jump: false, now: 0 });
    }
  }

  setColliders(colliders: readonly Collider[]): void {
    this.colliders = colliders;
  }

  /** Number of steps waiting for a server acknowledgement. */
  get pendingCount(): number {
    return this.historySize;
  }

  /** True when `sample` has not been consumed yet. */
  isNewSample(sample: ServerSample): boolean {
    return sample.t - this.lastSampleT > MIN_SAMPLE_GAP;
  }

  /** Snaps the body to the server state and drops all pending inputs (follow mode). */
  follow(sample: ServerSample): void {
    this.applySample(sample);
    this.historyStart = 0;
    this.historySize = 0;
    this.offX = 0;
    this.offY = 0;
    this.offZ = 0;
    this.offFace = 0;
    this.prevFace = this.body.faceY;
    this.prevX = this.body.x;
    this.prevY = this.body.y;
    this.prevZ = this.body.z;
    this.following = true;
    this.hasSample = true;
  }

  /**
   * Leaves follow mode. `shownX/Y/Z` is where the avatar is currently drawn; the difference to
   * the predicted body is smoothed away instead of popping.
   */
  resume(shownX: number, shownY: number, shownZ: number): void {
    this.following = false;
    const dx = shownX - this.body.x;
    const dy = shownY - this.body.y;
    const dz = shownZ - this.body.z;
    if (Math.hypot(dx, dy, dz) < RECONCILE_CONFIG.hardSnap) {
      this.offX = dx;
      this.offY = dy;
      this.offZ = dz;
      this.smoothRate = RECONCILE_CONFIG.smoothRateMedium;
    }
  }

  /** Advances the body by one fixed step using `input` and records it for reconciliation. */
  step(input: PredictedInput): void {
    this.prevX = this.body.x;
    this.prevY = this.body.y;
    this.prevZ = this.body.z;
    this.prevFace = this.body.faceY;
    this.now += SIM_DT;
    this.movement.step(this.body, input, this.colliders, SIM_DT, this.now);
    this.record(input);
  }

  /**
   * Reconciles with a fresh server sample: ack, snap, replay, then convert the position change
   * into a visual offset (or hard snap). Returns the error magnitude in metres.
   */
  reconcile(sample: ServerSample): number {
    const beforeX = this.body.x;
    const beforeY = this.body.y;
    const beforeZ = this.body.z;
    const beforeFace = this.body.faceY;

    this.ack(sample.lastInputSeq);
    this.applySample(sample);
    this.replay();

    const dx = this.body.x - beforeX;
    const dy = this.body.y - beforeY;
    const dz = this.body.z - beforeZ;
    const dFace = angleDiff(beforeFace, this.body.faceY);
    const error = Math.hypot(dx, dy, dz);
    this.lastError = error;

    if (error > RECONCILE_CONFIG.hardSnap) {
      this.offX = 0;
      this.offY = 0;
      this.offZ = 0;
      this.offFace = 0;
      this.prevFace = this.body.faceY;
      this.prevX = this.body.x;
      this.prevY = this.body.y;
      this.prevZ = this.body.z;
    } else if (error > RECONCILE_CONFIG.deadband) {
      // Keep what is drawn continuous: shift the interpolation start with the body and put the
      // difference into the decaying offset.
      this.prevX += dx;
      this.prevY += dy;
      this.prevZ += dz;
      this.offX -= dx;
      this.offY -= dy;
      this.offZ -= dz;
      this.prevFace += dFace;
      this.offFace -= dFace;
      this.smoothRate =
        error < RECONCILE_CONFIG.smoothMax
          ? RECONCILE_CONFIG.smoothRateSmall
          : RECONCILE_CONFIG.smoothRateMedium;
    }
    return error;
  }

  /** Decays the visual error offset. Call once per rendered frame. */
  smooth(frameDt: number): void {
    const k = Math.exp(-this.smoothRate * Math.max(0, frameDt));
    this.offX *= k;
    this.offY *= k;
    this.offZ *= k;
    this.offFace *= k;
    if (Math.abs(this.offX) + Math.abs(this.offY) + Math.abs(this.offZ) < 1e-4) {
      this.offX = 0;
      this.offY = 0;
      this.offZ = 0;
    }
  }

  /** Magnitude of the pending visual offset (metres). */
  get visualOffset(): number {
    return Math.hypot(this.offX, this.offY, this.offZ);
  }

  /** Writes the pose to draw: step interpolation (`alpha` 0..1) + smoothed error offset. */
  writePose(alpha: number, out: PredictedPose): void {
    const a = Math.min(1, Math.max(0, alpha));
    const b = this.body;
    out.x = this.prevX + (b.x - this.prevX) * a + this.offX;
    out.y = this.prevY + (b.y - this.prevY) * a + this.offY;
    out.z = this.prevZ + (b.z - this.prevZ) * a + this.offZ;
    // Heading is interpolated between fixed steps too (and error-smoothed), or turns look steppy.
    out.rotY = this.prevFace + angleDiff(this.prevFace, b.faceY) * a + this.offFace;
    out.vx = b.vx;
    out.vz = b.vz;
    out.grounded = b.grounded;
  }

  private applySample(sample: ServerSample): void {
    const body = this.body;
    let vy = 0;
    const gap = sample.t - this.lastSampleT;
    if (this.hasSample && gap > MIN_SAMPLE_GAP && gap < MAX_VY_SAMPLE_GAP) {
      vy = Math.max(-40, Math.min(20, (sample.y - this.lastSampleY) / gap));
    }
    body.x = sample.x;
    body.y = sample.y;
    body.z = sample.z;
    body.vx = sample.vx;
    body.vz = sample.vz;
    body.vy = vy;
    body.faceY = sample.rotY;
    const airborne =
      (this.movement.id === 'walk' || this.movement.id === 'downhill_sleigh' || this.movement.id === 'feast') &&
      (sample.anim === 'jump' || sample.anim === 'fall');
    body.grounded = !airborne;
    body.knockedUntil = NEVER;
    body.stunUntil = NEVER;
    if (sample.racer && this.movement.hydrate) this.movement.hydrate(body, sample.racer, this.now);
    if (sample.feast && this.movement.hydrateFeast) this.movement.hydrateFeast(body, sample.feast, this.now);
    this.lastSampleT = sample.t;
    this.lastSampleY = sample.y;
  }

  private record(input: PredictedInput): void {
    if (this.historySize >= HISTORY_CAPACITY) {
      this.historyStart = (this.historyStart + 1) % HISTORY_CAPACITY;
      this.historySize -= 1;
    }
    const slot = this.history[(this.historyStart + this.historySize) % HISTORY_CAPACITY];
    slot.seq = input.seq;
    slot.moveX = input.moveX;
    slot.moveZ = input.moveZ;
    slot.jump = input.jump;
    slot.now = this.now;
    this.historySize += 1;
  }

  private ack(lastInputSeq: number): void {
    while (this.historySize > 0 && this.history[this.historyStart].seq <= lastInputSeq) {
      this.historyStart = (this.historyStart + 1) % HISTORY_CAPACITY;
      this.historySize -= 1;
    }
  }

  private readonly replayInput: MoveInput = { moveX: 0, moveZ: 0, jump: false };

  private replay(): void {
    for (let i = 0; i < this.historySize; i += 1) {
      const entry = this.history[(this.historyStart + i) % HISTORY_CAPACITY];
      this.replayInput.moveX = entry.moveX;
      this.replayInput.moveZ = entry.moveZ;
      this.replayInput.jump = entry.jump;
      this.movement.step(this.body, this.replayInput, this.colliders, SIM_DT, entry.now);
    }
  }
}
