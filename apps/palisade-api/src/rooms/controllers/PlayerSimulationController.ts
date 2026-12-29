import type { Client } from 'colyseus';
import {
  EMPTY_PLAYER_INPUT,
  PLAYER_BOX_CONFIG,
  PLAYER_COLLISION_RADIUS,
  PLAYER_MAX_HP,
  SERVER_EVENTS,
  computeMapPlayerSpawnPosition,
  getNpcArchetype,
  sanitizePlayerInput,
  stepPlayerMovement,
  type CircleCollider2D,
  type MovablePlayerState,
  type PlayerAction,
  type PlayerInputPayload,
  type SpatialBoxGrid,
  type SpatialCircleGrid,
  type WorldBox,
} from '@average.dev/palisade-shared';
import type { PlayerSchema } from '../schema/GameState';
import type { CombatController } from './CombatController';
import type { RoomRuntimeContext } from './types';

const MAX_QUEUED_INPUTS_PER_PLAYER = 8;

interface MutableCircleCollider {
  id: string;
  x: number;
  z: number;
  radius: number;
}

/**
 * Manages player movement input queues, 20 Hz swept simulation,
 * shared per-tick actor colliders, and authoritative respawning.
 */
export class PlayerSimulationController {
  private readonly latestPlayerInputs = new Map<string, PlayerInputPayload>();
  private readonly pendingPlayerInputs = new Map<string, PlayerInputPayload[]>();
  private readonly playerVerticalVelocities = new Map<string, number>();
  private readonly sharedActorColliders: MutableCircleCollider[] = [];
  private readonly playerColliderIndex = new Map<string, number>();
  private readonly motionScratch: MovablePlayerState & { y: number; verticalVelocity: number } = {
    x: 0,
    y: PLAYER_BOX_CONFIG.yOffset,
    z: 0,
    rotationY: 0,
    vx: 0,
    vz: 0,
    verticalVelocity: 0,
    action: 'idle',
  };

  constructor(
    private readonly ctx: RoomRuntimeContext,
    private readonly combat: CombatController
  ) {}

  reset(): void {
    this.latestPlayerInputs.clear();
    this.pendingPlayerInputs.clear();
    this.playerVerticalVelocities.clear();
    this.sharedActorColliders.length = 0;
    this.playerColliderIndex.clear();
  }

  clearVerticalVelocities(): void {
    this.playerVerticalVelocities.clear();
  }

  initPlayer(sessionId: string): void {
    this.latestPlayerInputs.set(sessionId, { ...EMPTY_PLAYER_INPUT });
    this.pendingPlayerInputs.set(sessionId, []);
  }

  removePlayer(sessionId: string): void {
    this.latestPlayerInputs.delete(sessionId);
    this.pendingPlayerInputs.delete(sessionId);
    this.playerVerticalVelocities.delete(sessionId);
  }

  enqueuePlayerInput(sessionId: string, payload: unknown): void {
    if (!this.ctx.state.players.has(sessionId)) {
      return;
    }
    const sanitized = sanitizePlayerInput(payload);
    if (sanitized.aimYaw !== undefined) {
      this.combat.recordLatestAim(sessionId, sanitized.aimYaw, sanitized.aimPitch);
    }
    let queue = this.pendingPlayerInputs.get(sessionId);
    if (!queue) {
      queue = [];
      this.pendingPlayerInputs.set(sessionId, queue);
    }
    if (queue.length >= MAX_QUEUED_INPUTS_PER_PLAYER) {
      queue.shift();
    }
    queue.push(sanitized);
  }

  handlePlayerRespawn(client: Client): void {
    const state = this.ctx.state;
    const player = state.players.get(client.sessionId);
    if (
      !player ||
      !this.ctx.getModeHandler().capabilities.allowPlayerRespawn ||
      state.phase !== 'playing' ||
      !player.hasChosenBuild ||
      player.alive ||
      player.hp > 0
    ) {
      return;
    }

    const spawn = computeMapPlayerSpawnPosition(
      this.ctx.getActiveMap(),
      player.joinOrder,
      this.ctx.getPlayerSpawnMinRadius()
    );
    player.x = spawn.x;
    player.y = spawn.y;
    player.z = spawn.z;
    player.vx = 0;
    player.vz = 0;
    player.hp = PLAYER_MAX_HP;
    player.alive = true;
    player.action = 'idle';
    this.combat.resetPlayerCombat(client.sessionId, player.weaponStyle);

    this.ctx.broadcastEvent(SERVER_EVENTS.COMBAT_RESPAWN, {
      sessionId: client.sessionId,
      x: spawn.x,
      y: spawn.y,
      z: spawn.z,
    });
  }

  stepPlayers(dtSeconds: number, nowMs: number): void {
    const collisionIndex = this.ctx.getCollisionIndex();
    const structureColliders = collisionIndex.getStructureColliders();
    const solidBoxGrid = collisionIndex.getSolidBoxGrid();
    const staticCircleGrid = collisionIndex.getStaticCircleGrid();
    const mapCollision = collisionIndex.getMapCollision();
    const mapSize = this.ctx.getActiveMap().playableSize;

    this.rebuildSharedActorColliders();

    this.ctx.state.players.forEach((player, sessionId) => {
      this.simulatePlayer(
        player,
        sessionId,
        dtSeconds,
        nowMs,
        mapSize,
        structureColliders,
        mapCollision.movementBoxes,
        solidBoxGrid,
        mapCollision.movementCircles,
        staticCircleGrid
      );
    });
  }

  private rebuildSharedActorColliders(): void {
    this.sharedActorColliders.length = 0;
    this.playerColliderIndex.clear();
    const state = this.ctx.state;

    state.players.forEach((p, id) => {
      if (!p.alive) {
        return;
      }
      this.playerColliderIndex.set(id, this.sharedActorColliders.length);
      this.sharedActorColliders.push({
        id,
        x: p.x,
        z: p.z,
        radius: PLAYER_COLLISION_RADIUS,
      });
    });

    state.npcs.forEach((npc) => {
      if (!npc.alive || npc.role === 'defender') {
        return;
      }
      const arch = getNpcArchetype(npc.archetypeId);
      this.sharedActorColliders.push({
        id: npc.id,
        x: npc.x,
        z: npc.z,
        radius: arch?.collisionRadius ?? 0.42,
      });
    });
  }

  private simulatePlayer(
    player: PlayerSchema,
    sessionId: string,
    dtSeconds: number,
    nowMs: number,
    mapSize: number,
    structureColliders: readonly WorldBox[],
    mapBoxes: readonly WorldBox[],
    solidBoxGrid: SpatialBoxGrid,
    mapCircles: readonly CircleCollider2D[],
    staticCircleGrid: SpatialCircleGrid
  ): void {
    const queue = this.pendingPlayerInputs.get(sessionId);
    if (!player.alive) {
      player.vx = 0;
      player.vz = 0;
      player.y = PLAYER_BOX_CONFIG.yOffset;
      this.playerVerticalVelocities.delete(sessionId);
      if (queue) {
        queue.length = 0;
      }
      return;
    }

    const lockYaw = this.combat.resolveAttackFacingLock(sessionId, nowMs);
    const motion = this.motionScratch;
    motion.x = player.x;
    motion.y = player.y;
    motion.z = player.z;
    motion.rotationY = player.rotationY;
    motion.vx = player.vx;
    motion.vz = player.vz;
    motion.verticalVelocity = this.playerVerticalVelocities.get(sessionId) ?? 0;
    motion.action = player.action as PlayerAction;

    if (!queue || queue.length === 0) {
      const latest = this.latestPlayerInputs.get(sessionId) ?? EMPTY_PLAYER_INPUT;
      const moveSpeedMultiplier = this.combat.stepMoveSpeedMultiplier(
        sessionId,
        player.weaponStyle,
        dtSeconds
      );
      stepPlayerMovement(motion, latest, dtSeconds, {
        moveSpeedMultiplier,
        mapSize,
        structureColliders,
        mapBoxes,
        solidBoxGrid,
        mapCircles,
        staticCircleGrid,
        actorColliders: this.sharedActorColliders,
        excludeActorId: sessionId,
      });
      player.x = motion.x;
      player.y = motion.y;
      player.z = motion.z;
      player.vx = motion.vx;
      player.vz = motion.vz;
      player.action = motion.action;
      player.rotationY = lockYaw !== undefined ? lockYaw : motion.rotationY;
      this.playerVerticalVelocities.set(sessionId, motion.verticalVelocity);
      if (typeof latest.seq === 'number' && latest.seq > player.lastInputSeq) {
        player.lastInputSeq = latest.seq;
      }
    } else {
      const subDt = dtSeconds / queue.length;
      for (const input of queue) {
        const moveSpeedMultiplier = this.combat.stepMoveSpeedMultiplier(
          sessionId,
          player.weaponStyle,
          subDt
        );
        stepPlayerMovement(motion, input, subDt, {
          moveSpeedMultiplier,
          mapSize,
          structureColliders,
          mapBoxes,
          solidBoxGrid,
          mapCircles,
          staticCircleGrid,
          actorColliders: this.sharedActorColliders,
          excludeActorId: sessionId,
        });
        if (lockYaw !== undefined) {
          motion.rotationY = lockYaw;
        }
        if (typeof input.seq === 'number' && input.seq > player.lastInputSeq) {
          player.lastInputSeq = input.seq;
        }
        this.latestPlayerInputs.set(sessionId, { ...input, jump: false });
      }
      player.x = motion.x;
      player.y = motion.y;
      player.z = motion.z;
      player.vx = motion.vx;
      player.vz = motion.vz;
      player.action = motion.action;
      player.rotationY = motion.rotationY;
      this.playerVerticalVelocities.set(sessionId, motion.verticalVelocity);
      queue.length = 0;
    }

    const idx = this.playerColliderIndex.get(sessionId);
    if (idx !== undefined) {
      const collider = this.sharedActorColliders[idx];
      collider.x = player.x;
      collider.z = player.z;
    }
  }
}
