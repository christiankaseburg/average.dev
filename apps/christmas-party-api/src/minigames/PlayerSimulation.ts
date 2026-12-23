import {
  NEVER,
  NO_INPUT,
  WALK_MOVEMENT,
  isKnocked,
  resolvePush,
  separateBodies,
  teleportBody,
  type Collider,
  type GameEvent,
  type MovementModel,
  type PlayerBody,
  type PlayerInputPayload,
} from '@average.dev/christmas-party-shared';
import type { PartyState } from '../rooms/schema/PartyState';

interface StoredInput {
  seq: number;
  moveX: number;
  moveZ: number;
  jump: boolean;
  pushHeld: boolean;
  pushQueued: boolean;
}

export interface SpawnPoint {
  x: number;
  y: number;
  z: number;
  faceY: number;
}

/**
 * Runs the shared kinematic physics for every active player. Minigames provide colliders and
 * decide who is active/frozen; this class is the single place that integrates bodies.
 */
export class PlayerSimulation {
  readonly bodies = new Map<string, PlayerBody>();
  colliders: Collider[] = [];
  movement: MovementModel = WALK_MOVEMENT;
  /** Simulation clock in seconds. Only advances while a round is running (frozen while paused). */
  now = 0;
  private readonly inputs = new Map<string, StoredInput>();
  private readonly frozen = new Set<string>();

  constructor(
    private readonly state: PartyState,
    private readonly emit: (event: GameEvent) => void
  ) {}

  reset(colliders: Collider[], movement: MovementModel = WALK_MOVEMENT): void {
    this.movement = movement;
    this.bodies.clear();
    this.inputs.clear();
    this.frozen.clear();
    this.colliders = colliders;
    this.now = 0;
  }

  spawn(sessionId: string, point: SpawnPoint): PlayerBody {
    const existing = this.bodies.get(sessionId);
    if (existing) {
      teleportBody(existing, point.x, point.y, point.z, point.faceY);
      existing.pushCooldownUntil = NEVER;
      existing.pushAnimUntil = NEVER;
      this.frozen.delete(sessionId);
      return existing;
    }
    const body = this.movement.createBody(point.x, point.y, point.z, point.faceY);
    this.bodies.set(sessionId, body);
    this.frozen.delete(sessionId);
    return body;
  }

  remove(sessionId: string): void {
    this.bodies.delete(sessionId);
    this.inputs.delete(sessionId);
    this.frozen.delete(sessionId);
  }

  freeze(sessionId: string): void {
    this.frozen.add(sessionId);
    const body = this.bodies.get(sessionId);
    if (body) {
      body.vx = 0;
      body.vz = 0;
    }
  }

  isFrozen(sessionId: string): boolean {
    return this.frozen.has(sessionId);
  }

  setInput(sessionId: string, payload: PlayerInputPayload): void {
    const prev = this.inputs.get(sessionId);
    const pushHeld = Boolean(payload.push);
    const pushQueued = (prev?.pushQueued ?? false) || (pushHeld && !prev?.pushHeld);
    this.inputs.set(sessionId, {
      seq: Number.isFinite(payload.seq) ? Math.max(0, Math.floor(payload.seq)) : (prev?.seq ?? 0),
      moveX: Number.isFinite(payload.moveX) ? payload.moveX : 0,
      moveZ: Number.isFinite(payload.moveZ) ? payload.moveZ : 0,
      jump: Boolean(payload.jump),
      pushHeld,
      pushQueued,
    });
  }

  /** Returns true once per button press (latched) so a minigame can use it as an action (items). */
  consumeAction(sessionId: string): boolean {
    const input = this.inputs.get(sessionId);
    if (!input?.pushQueued) return false;
    input.pushQueued = false;
    return true;
  }

  clearInput(sessionId: string): void {
    this.inputs.delete(sessionId);
  }

  private isSteppable(sessionId: string): boolean {
    const player = this.state.players.get(sessionId);
    return Boolean(player?.active) && !this.frozen.has(sessionId) && this.bodies.has(sessionId);
  }

  /** Advances all steppable players by dt and syncs transforms into the schema. */
  stepAll(dt: number): void {
    this.now += dt;
    const ids = [...this.bodies.keys()].filter((id) => this.isSteppable(id));

    // Pushes first so impulses integrate this tick.
    const candidates = ids.map((id) => ({ id, body: this.bodies.get(id) as PlayerBody }));
    for (const attacker of this.movement.allowsPush ? candidates : []) {
      const input = this.inputs.get(attacker.id);
      if (!input?.pushQueued) continue;
      input.pushQueued = false;
      const disabled = isKnocked(attacker.body, this.now) || this.now < attacker.body.stunUntil;
      const result = resolvePush(attacker, candidates, this.now, disabled);
      if (!result.performed) continue;
      if (result.hits.length === 0) {
        this.emit({ type: 'push_miss', attackerId: attacker.id });
      }
      for (const targetId of result.hits) {
        this.emit({ type: 'push_hit', attackerId: attacker.id, targetId });
      }
    }

    for (const id of ids) {
      const body = this.bodies.get(id) as PlayerBody;
      const player = this.state.players.get(id);
      const stored = this.inputs.get(id);
      const input = player?.connected && stored ? stored : NO_INPUT;
      this.movement.step(body, input, this.colliders, dt, this.now);
    }
    const stepped = ids.map((id) => this.bodies.get(id) as PlayerBody);
    if (this.movement.collide) {
      for (const hit of this.movement.collide(stepped, this.now)) {
        this.emit({ type: 'bump', sessionId: ids[hit.a], otherId: ids[hit.b], strength: hit.strength });
      }
    } else {
      separateBodies(stepped, this.movement.separationRadius);
    }
    this.syncState(ids);
  }

  /** Writes body data into PlayerState for the given ids (defaults to all bodies). */
  syncState(ids: Iterable<string> = this.bodies.keys()): void {
    for (const id of ids) {
      const body = this.bodies.get(id);
      const player = this.state.players.get(id);
      if (!body || !player) continue;
      player.x = body.x;
      player.y = body.y;
      player.z = body.z;
      player.rotY = body.faceY;
      player.vx = body.vx;
      player.vz = body.vz;
      player.anim = this.movement.deriveAnim(body, this.now);
      player.lastInputSeq = this.inputs.get(id)?.seq ?? 0;
    }
  }
}
