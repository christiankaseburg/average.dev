import {
  stepPlayerMovement,
  type PlayerAction,
  type PlayerInputPayload,
} from '@average.dev/palisade-shared';
import type { RenderPlayerBox } from '../core/SceneLayer';

export interface PredictedLocalState {
  sessionId: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  vx: number;
  vz: number;
  action: PlayerAction;
}

interface PendingInput {
  seq: number;
  input: PlayerInputPayload;
  dtSeconds: number;
}

const MAX_PENDING_INPUTS = 120;
const SNAP_ERROR_THRESHOLD = 1.5;
const SMOOTH_CORRECTION_FACTOR = 0.25;

/**
 * Predicts local player movement using the shared deterministic stepPlayerMovement()
 * and reconciles gracefully with authoritative Colyseus server updates via sequence replay.
 */
export class LocalPlayerPredictor {
  private state: PredictedLocalState | null = null;
  private pendingInputs: PendingInput[] = [];

  syncFromSpawn(player: RenderPlayerBox): void {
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
      action: player.action ?? 'idle',
    };
    this.pendingInputs = [];
  }

  stepFrame(input: PlayerInputPayload, dtSeconds: number): void {
    if (!this.state) {
      return;
    }
    stepPlayerMovement(this.state, input, dtSeconds);
  }

  setAimRotationY(rotationY: number): void {
    if (!this.state || !Number.isFinite(rotationY)) {
      return;
    }
    this.state.rotationY = rotationY;
  }

  recordSentInput(input: PlayerInputPayload, dtSeconds: number): void {
    if (typeof input.seq !== 'number' || dtSeconds <= 0) {
      return;
    }
    this.pendingInputs.push({
      seq: input.seq,
      input: { ...input },
      dtSeconds,
    });
    if (this.pendingInputs.length > MAX_PENDING_INPUTS) {
      this.pendingInputs.splice(0, this.pendingInputs.length - MAX_PENDING_INPUTS);
    }
  }

  reconcile(serverPlayer: RenderPlayerBox): void {
    if (!this.state || this.state.sessionId !== serverPlayer.sessionId) {
      this.syncFromSpawn(serverPlayer);
      return;
    }

    const ackedSeq = serverPlayer.lastInputSeq ?? 0;
    this.pendingInputs = this.pendingInputs.filter((entry) => entry.seq > ackedSeq);

    const replayed = {
      x: serverPlayer.x,
      z: serverPlayer.z,
      rotationY: serverPlayer.rotationY ?? this.state.rotationY,
      vx: serverPlayer.vx ?? 0,
      vz: serverPlayer.vz ?? 0,
      action: (serverPlayer.action ?? 'idle') as PlayerAction,
    };

    for (const pending of this.pendingInputs) {
      stepPlayerMovement(replayed, pending.input, pending.dtSeconds);
    }

    const errX = replayed.x - this.state.x;
    const errZ = replayed.z - this.state.z;
    const errorDist = Math.hypot(errX, errZ);

    this.state.y = serverPlayer.y;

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
  }

  getState(): PredictedLocalState | null {
    return this.state ? { ...this.state } : null;
  }

  reset(): void {
    this.state = null;
    this.pendingInputs = [];
  }
}
