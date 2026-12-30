import {
  PLAYER_JUMP_CONFIG,
  SIM_RATE_HZ,
  UV_MAP_CONFIG,
  createCombatSlowdownState,
  getBufferedComboStartDelaySeconds,
  getCombatAttackStep,
  getCombatMoveSpeedMultiplier,
  normalizeYaw,
  resetCombatSlowdownState,
  stepCombatSlowdown,
  stepPlayerMovement,
  triggerCombatAttack,
  type CircleCollider2D,
  type MapVoidFallSpec,
  type PlayerAction,
  type PlayerInputPayload,
  type SkillCastPolicy,
  type SpatialBoxGrid,
  type SpatialCircleGrid,
  type WeaponStyle,
  type WorldBox,
} from '@average.dev/palisade-shared';
import type { RenderPlayerCharacter } from '../core/SceneLayer';

export interface PredictedLocalState {
  sessionId: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  vx: number;
  vz: number;
  verticalVelocity: number;
  action: PlayerAction;
}

interface PendingInput {
  seq: number;
  input: PlayerInputPayload;
  dtSeconds: number;
  moveSpeedMultiplier: number;
}

const MAX_PENDING_INPUTS = 120;
const MIN_INPUT_DT_SECONDS = 0.001;
const MAX_INPUT_DT_SECONDS = 0.1;
const DEFAULT_INPUT_DT_SECONDS = 1 / SIM_RATE_HZ;
const SNAP_ERROR_THRESHOLD = 1.5;
const SMOOTH_CORRECTION_FACTOR = 0.25;

function getNowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

const DEFAULT_SKILL_CAST_POLICY: SkillCastPolicy = {
  movementMode: 'locked',
  blockBasicActions: true,
  aimMode: 'until_launch',
};

interface ActiveSkillLockState {
  remainingSeconds: number;
  aimRemainingSeconds: number;
  policy: SkillCastPolicy;
  lockedAimYaw: number | null;
}

/**
 * Predicts local player movement using the shared deterministic stepPlayerMovement()
 * and reconciles gracefully with authoritative Colyseus server updates via sequence replay.
 */
export class LocalPlayerPredictor {
  private state: PredictedLocalState | null = null;
  private pendingInputs: PendingInput[] = [];
  private lastRecordedInputMs: number | null = null;
  private readonly combatState = createCombatSlowdownState('unarmed');
  private attackAimYaw: number | null = null;
  private attackAimTimerSeconds = 0;
  private activeSkillLock: ActiveSkillLockState | null = null;
  private externalMovementLocked = false;
  private localAlive = true;
  private mapSize: number = UV_MAP_CONFIG.size;
  private voidFall: MapVoidFallSpec | undefined = undefined;
  private mapBoxes: readonly WorldBox[] = [];
  private mapCircles: readonly CircleCollider2D[] = [];
  private structureColliders: readonly WorldBox[] = [];
  private solidBoxGrid: SpatialBoxGrid | null = null;
  private staticCircleGrid: SpatialCircleGrid | null = null;
  private actorColliders: readonly CircleCollider2D[] = [];

  setMapCollision(
    mapSize: number,
    mapBoxes: readonly WorldBox[],
    mapCircles: readonly CircleCollider2D[],
    voidFall?: MapVoidFallSpec
  ): void {
    this.mapSize = mapSize;
    this.mapBoxes = mapBoxes;
    this.mapCircles = mapCircles;
    this.voidFall = voidFall;
  }

  reposition(x: number, y: number, z: number): void {
    if (!this.state) {
      return;
    }
    this.state.x = x;
    this.state.y = y;
    this.state.z = z;
    this.state.vx = 0;
    this.state.vz = 0;
    this.state.verticalVelocity = 0;
    this.state.action = 'idle';
    this.pendingInputs = [];
    this.lastRecordedInputMs = null;
    this.attackAimYaw = null;
    this.attackAimTimerSeconds = 0;
    this.activeSkillLock = null;
    resetCombatSlowdownState(this.combatState);
  }

  setStructureColliders(colliders: readonly WorldBox[]): void {
    this.structureColliders = colliders;
  }

  setSolidBoxGrid(grid: SpatialBoxGrid | null): void {
    this.solidBoxGrid = grid;
  }

  setStaticCircleGrid(grid: SpatialCircleGrid | null): void {
    this.staticCircleGrid = grid;
  }

  setActorColliders(actors: readonly CircleCollider2D[]): void {
    this.actorColliders = actors;
  }

  syncFromSpawn(player: RenderPlayerCharacter): void {
    if (this.state && this.state.sessionId === player.sessionId) {
      return;
    }
    this.state = {
      sessionId: player.sessionId,
      x: player.x,
      y: player.y,
      z: player.z,
      rotationY: player.rotationY ?? 0,
      vx: player.vx ?? 0,
      vz: player.vz ?? 0,
      verticalVelocity: 0,
      action: player.action ?? 'idle',
    };
    this.pendingInputs = [];
    this.lastRecordedInputMs = null;
    this.activeSkillLock = null;
    this.combatState.activeStyle = player.weaponStyle ?? 'unarmed';
    resetCombatSlowdownState(this.combatState);
  }

  lockSkillCast(
    durationSeconds: number,
    aimYaw?: number,
    anchorPosition?: { x: number; y: number; z: number },
    policy: SkillCastPolicy = DEFAULT_SKILL_CAST_POLICY
  ): void {
    const safeDuration = Math.max(0, durationSeconds);
    const aimTrackingSeconds =
      policy.aimMode === 'until_launch'
        ? Math.min(safeDuration, Math.max(0, policy.aimTrackingSeconds ?? safeDuration))
        : policy.aimMode === 'free'
          ? safeDuration
          : 0;
    const normalizedYaw =
      typeof aimYaw === 'number' && Number.isFinite(aimYaw)
        ? normalizeYaw(aimYaw)
        : (this.state?.rotationY ?? null);

    if (policy.movementMode === 'locked') {
      this.pendingInputs = [];
    }
    this.attackAimYaw = null;
    this.attackAimTimerSeconds = 0;
    if (policy.blockBasicActions) {
      resetCombatSlowdownState(this.combatState);
    }

    this.activeSkillLock =
      safeDuration > 0
        ? {
            remainingSeconds: safeDuration,
            aimRemainingSeconds: aimTrackingSeconds,
            policy,
            lockedAimYaw: policy.aimMode === 'free' ? null : normalizedYaw,
          }
        : null;

    if (this.state) {
      if (anchorPosition) {
        this.state.x = anchorPosition.x;
        this.state.y = anchorPosition.y;
        this.state.z = anchorPosition.z;
      }
      if (policy.movementMode === 'locked') {
        this.state.vx = 0;
        this.state.vz = 0;
        this.state.verticalVelocity = 0;
        this.state.action = 'idle';
      }
      if (normalizedYaw !== null && policy.aimMode !== 'free') {
        this.state.rotationY = normalizedYaw;
      }
    }
  }

  isSkillCastLocked(): boolean {
    return this.activeSkillLock !== null && this.activeSkillLock.remainingSeconds > 0;
  }

  isSkillMovementLocked(): boolean {
    return (
      this.activeSkillLock !== null &&
      this.activeSkillLock.remainingSeconds > 0 &&
      this.activeSkillLock.policy.movementMode === 'locked'
    );
  }

  setExternalMovementLocked(locked: boolean): void {
    const next = Boolean(locked);
    if (this.externalMovementLocked === next) {
      return;
    }
    this.externalMovementLocked = next;
    if (next) {
      this.pendingInputs = [];
      if (this.state) {
        this.state.vx = 0;
        this.state.vz = 0;
        this.state.verticalVelocity = 0;
        if (this.localAlive) {
          this.state.action = 'idle';
        }
      }
    }
  }

  isMovementLocked(): boolean {
    return this.externalMovementLocked || this.isSkillMovementLocked();
  }

  isSkillBasicActionBlocked(): boolean {
    return (
      this.activeSkillLock !== null &&
      this.activeSkillLock.remainingSeconds > 0 &&
      this.activeSkillLock.policy.blockBasicActions
    );
  }

  isSkillAimTracking(): boolean {
    return (
      this.activeSkillLock !== null &&
      this.activeSkillLock.remainingSeconds > 0 &&
      this.activeSkillLock.policy.aimMode === 'until_launch' &&
      this.activeSkillLock.aimRemainingSeconds > 0
    );
  }

  updateSkillAimYaw(aimYaw: number, lockAfter = false): void {
    if (!this.activeSkillLock || !Number.isFinite(aimYaw)) {
      return;
    }
    const normalized = normalizeYaw(aimYaw);
    if (lockAfter) {
      this.activeSkillLock.aimRemainingSeconds = 0;
      this.activeSkillLock.lockedAimYaw = normalized;
    } else if (
      this.activeSkillLock.policy.aimMode === 'until_launch' &&
      this.activeSkillLock.aimRemainingSeconds > 0
    ) {
      this.activeSkillLock.lockedAimYaw = normalized;
    } else if (this.activeSkillLock.policy.aimMode === 'locked') {
      return;
    }
    if (this.state && this.activeSkillLock.policy.aimMode !== 'free') {
      this.state.rotationY = normalized;
    }
  }

  triggerAttack(
    weaponStyle: WeaponStyle,
    explicitComboStep?: 1 | 2,
    aimYaw?: number
  ): 1 | 2 | null {
    if (!this.state || !this.localAlive || this.isSkillBasicActionBlocked()) {
      return null;
    }
    const stepNumber = triggerCombatAttack(this.combatState, weaponStyle, explicitComboStep);
    if (stepNumber === null) {
      return null;
    }
    if (typeof aimYaw === 'number' && Number.isFinite(aimYaw)) {
      const normalized = normalizeYaw(aimYaw);
      const step = getCombatAttackStep(weaponStyle, stepNumber);
      const timeScale = step.timeScale > 0 ? step.timeScale : 1;
      const comboDelay =
        stepNumber === 2 && this.combatState.bufferedNext
          ? getBufferedComboStartDelaySeconds(this.combatState)
          : 0;
      const releaseSeconds = step.delivery.releaseOffsetSeconds / timeScale;
      const readySeconds =
        (step.clipDurationSeconds / timeScale) * (step.attackReadyProgress ?? 0.94);
      this.attackAimYaw = normalized;
      this.attackAimTimerSeconds =
        comboDelay + Math.max(readySeconds, releaseSeconds + 0.14);
      this.state.rotationY = normalized;
    }
    return stepNumber;
  }

  isAttackAimLocked(): boolean {
    return this.attackAimTimerSeconds > 0 || this.combatState.activeStep !== null;
  }

  updateAttackAimYaw(aimYaw: number): void {
    if (!this.state || !this.isAttackAimLocked() || !Number.isFinite(aimYaw)) {
      return;
    }
    const normalized = normalizeYaw(aimYaw);
    this.attackAimYaw = normalized;
    this.state.rotationY = normalized;
  }

  getBufferedComboDelaySeconds(): number {
    return getBufferedComboStartDelaySeconds(this.combatState);
  }

  isComboBuffered(): boolean {
    return this.combatState.bufferedNext;
  }

  setLocalAlive(alive: boolean): void {
    this.localAlive = alive;
    if (!alive && this.state) {
      this.state.vx = 0;
      this.state.vz = 0;
      this.state.y = PLAYER_JUMP_CONFIG.baseY;
      this.state.verticalVelocity = 0;
      this.state.action = 'downed';
      this.attackAimYaw = null;
      this.attackAimTimerSeconds = 0;
      this.activeSkillLock = null;
      resetCombatSlowdownState(this.combatState);
    } else if (alive && this.state && this.state.action === 'downed') {
      this.state.action = 'idle';
    }
  }

  stepFrame(input: PlayerInputPayload, dtSeconds: number): void {
    if (!this.state) {
      return;
    }
    if (!this.localAlive) {
      this.state.vx = 0;
      this.state.vz = 0;
      this.state.action = 'downed';
      return;
    }
    let skillSpeedMultiplier = 1;
    if (this.activeSkillLock) {
      this.activeSkillLock.remainingSeconds = Math.max(
        0,
        this.activeSkillLock.remainingSeconds - dtSeconds
      );
      this.activeSkillLock.aimRemainingSeconds = Math.max(
        0,
        this.activeSkillLock.aimRemainingSeconds - dtSeconds
      );
      const lock = this.activeSkillLock;
      if (lock.remainingSeconds <= 0) {
        this.activeSkillLock = null;
      } else if (lock.policy.movementMode === 'locked') {
        this.state.vx = 0;
        this.state.vz = 0;
        this.state.action = 'idle';
        if (lock.lockedAimYaw !== null && lock.policy.aimMode !== 'free') {
          this.state.rotationY = lock.lockedAimYaw;
        }
        return;
      } else if (lock.policy.movementMode === 'slowed') {
        skillSpeedMultiplier = Math.max(
          0.1,
          Math.min(1, lock.policy.moveSpeedMultiplier ?? 0.5)
        );
      }
    }
    if (this.externalMovementLocked) {
      this.state.vx = 0;
      this.state.vz = 0;
      this.state.verticalVelocity = 0;
      this.state.action = 'idle';
      return;
    }
    const moveSpeedMultiplier =
      stepCombatSlowdown(this.combatState, dtSeconds) * skillSpeedMultiplier;
    stepPlayerMovement(this.state, input, dtSeconds, {
      moveSpeedMultiplier,
      mapSize: this.mapSize,
      structureColliders: this.structureColliders,
      mapBoxes: this.mapBoxes,
      solidBoxGrid: this.solidBoxGrid ?? undefined,
      mapCircles: this.mapCircles,
      staticCircleGrid: this.staticCircleGrid ?? undefined,
      actorColliders: this.actorColliders,
      voidFall: this.voidFall,
    });
    if (
      this.activeSkillLock &&
      this.activeSkillLock.lockedAimYaw !== null &&
      this.activeSkillLock.policy.aimMode !== 'free'
    ) {
      this.state.rotationY = this.activeSkillLock.lockedAimYaw;
    } else if (this.attackAimTimerSeconds > 0 && this.attackAimYaw !== null) {
      this.attackAimTimerSeconds = Math.max(0, this.attackAimTimerSeconds - dtSeconds);
      this.state.rotationY = this.attackAimYaw;
      if (this.attackAimTimerSeconds <= 0) {
        this.attackAimYaw = null;
      }
    }
  }

  // [CAMERA_VIEW: third-person]
  setFacingYawOverride(rotationY: number): void {
    if (
      !this.state ||
      !Number.isFinite(rotationY) ||
      (this.isSkillCastLocked() && !this.isSkillAimTracking())
    ) {
      return;
    }
    this.state.rotationY = rotationY;
  }

  recordSentInput(input: PlayerInputPayload, dtSeconds?: number, nowMs?: number): void {
    if (typeof input.seq !== 'number' || this.isMovementLocked()) {
      return;
    }

    const effectiveDt = this.resolveInputDt(dtSeconds, nowMs);
    if (effectiveDt === null) {
      return;
    }

    this.pendingInputs.push({
      seq: input.seq,
      input: { ...input },
      dtSeconds: effectiveDt,
      moveSpeedMultiplier: getCombatMoveSpeedMultiplier(this.combatState),
    });
    if (this.pendingInputs.length > MAX_PENDING_INPUTS) {
      this.pendingInputs.splice(0, this.pendingInputs.length - MAX_PENDING_INPUTS);
    }
  }

  reconcile(serverPlayer: RenderPlayerCharacter): void {
    if (!this.state || this.state.sessionId !== serverPlayer.sessionId) {
      this.syncFromSpawn(serverPlayer);
      return;
    }

    const ackedSeq = serverPlayer.lastInputSeq ?? 0;
    this.pendingInputs = this.pendingInputs.filter((entry) => entry.seq > ackedSeq);

    if (this.isMovementLocked()) {
      const errX = serverPlayer.x - this.state.x;
      const errZ = serverPlayer.z - this.state.z;
      const errorDist = Math.hypot(errX, errZ);
      if (errorDist >= SNAP_ERROR_THRESHOLD) {
        this.state.x = serverPlayer.x;
        this.state.z = serverPlayer.z;
      } else if (errorDist > 0.001) {
        this.state.x += errX * SMOOTH_CORRECTION_FACTOR;
        this.state.z += errZ * SMOOTH_CORRECTION_FACTOR;
      }
      this.state.vx = 0;
      this.state.vz = 0;
      this.state.action = 'idle';
      if (
        this.activeSkillLock &&
        this.activeSkillLock.lockedAimYaw !== null &&
        this.activeSkillLock.policy.aimMode !== 'free'
      ) {
        this.state.rotationY = this.activeSkillLock.lockedAimYaw;
      }
      return;
    }

    const replayed = {
      x: serverPlayer.x,
      z: serverPlayer.z,
      rotationY: serverPlayer.rotationY ?? this.state.rotationY,
      vx: serverPlayer.vx ?? 0,
      vz: serverPlayer.vz ?? 0,
      action: (serverPlayer.action ?? 'idle') as PlayerAction,
    };

    for (const pending of this.pendingInputs) {
      stepPlayerMovement(replayed, pending.input, pending.dtSeconds, {
        moveSpeedMultiplier: pending.moveSpeedMultiplier,
        mapSize: this.mapSize,
        structureColliders: this.structureColliders,
        mapBoxes: this.mapBoxes,
        solidBoxGrid: this.solidBoxGrid ?? undefined,
        mapCircles: this.mapCircles,
        actorColliders: this.actorColliders,
      });
    }

    const errX = replayed.x - this.state.x;
    const errZ = replayed.z - this.state.z;
    const errorDist = Math.hypot(errX, errZ);

    const isLocallyGrounded =
      this.state.y <= PLAYER_JUMP_CONFIG.baseY + 0.01 &&
      this.state.verticalVelocity <= 0 &&
      !this.voidFall;
    if (
      isLocallyGrounded ||
      Math.abs(serverPlayer.y - this.state.y) > 0.85 ||
      (this.voidFall && serverPlayer.y < PLAYER_JUMP_CONFIG.baseY - 0.1)
    ) {
      this.state.y = serverPlayer.y;
      if (
        !this.voidFall &&
        this.state.y <= PLAYER_JUMP_CONFIG.baseY + 0.001
      ) {
        this.state.verticalVelocity = 0;
      }
    }

    if (errorDist >= SNAP_ERROR_THRESHOLD) {
      this.state.x = replayed.x;
      this.state.z = replayed.z;
      this.state.rotationY = replayed.rotationY;
      this.state.vx = replayed.vx;
      this.state.vz = replayed.vz;
      this.state.action = replayed.action;
      return;
    }

    if (errorDist > 0.001) {
      this.state.x += errX * SMOOTH_CORRECTION_FACTOR;
      this.state.z += errZ * SMOOTH_CORRECTION_FACTOR;
    }
    if (this.attackAimTimerSeconds > 0 && this.attackAimYaw !== null) {
      this.state.rotationY = this.attackAimYaw;
    }
  }

  getState(): PredictedLocalState | null {
    return this.state ? { ...this.state } : null;
  }

  reset(): void {
    this.state = null;
    this.pendingInputs = [];
    this.lastRecordedInputMs = null;
    this.structureColliders = [];
    this.solidBoxGrid = null;
    this.staticCircleGrid = null;
    this.mapBoxes = [];
    this.mapCircles = [];
    this.actorColliders = [];
    this.mapSize = UV_MAP_CONFIG.size;
    this.voidFall = undefined;
    this.attackAimYaw = null;
    this.attackAimTimerSeconds = 0;
    this.activeSkillLock = null;
    this.externalMovementLocked = false;
    this.localAlive = true;
    resetCombatSlowdownState(this.combatState);
  }

  private resolveInputDt(dtSeconds?: number, nowMs?: number): number | null {
    if (typeof dtSeconds === 'number') {
      if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) {
        return null;
      }
      return Math.min(dtSeconds, MAX_INPUT_DT_SECONDS);
    }

    const timestamp = nowMs ?? getNowMs();
    if (this.lastRecordedInputMs === null) {
      this.lastRecordedInputMs = timestamp;
      return DEFAULT_INPUT_DT_SECONDS;
    }

    const rawDt = (timestamp - this.lastRecordedInputMs) / 1000;
    this.lastRecordedInputMs = timestamp;
    return Math.max(MIN_INPUT_DT_SECONDS, Math.min(rawDt, MAX_INPUT_DT_SECONDS));
  }
}
