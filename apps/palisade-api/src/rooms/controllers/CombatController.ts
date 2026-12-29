import type { Client } from 'colyseus';
import {
  PLAYER_HIT_HEIGHT,
  PLAYER_HIT_RADIUS,
  SERVER_EVENTS,
  clampMuzzleOriginToStructures,
  computeAimDirectionFromYawPitch,
  createCombatSlowdownState,
  createProjectileState,
  getBufferedComboStartDelaySeconds,
  getCombatAttackStep,
  getDefaultWeaponIdForStyle,
  getNpcArchetype,
  getProjectileDefinition,
  isWeaponId,
  isWeaponStyle,
  normalizeYaw,
  resetCombatSlowdownState,
  resolveMeleeAttack,
  resolveWeaponDefinition,
  sanitizeWeaponIdForClass,
  stepCombatSlowdown,
  stepProjectileSimulation,
  triggerCombatAttack,
  type ActiveProjectileState,
  type CombatSlowdownState,
  type CombatantTarget,
  type PlayerAttackPayload,
  type PlayerWeaponPayload,
  type ProjectileSpawnSocket,
  type StructureSnapshot,
  type Vec3,
  type WeaponId,
  type WeaponStyle,
} from '@average.dev/palisade-shared';
import type { SpawnProjectileParams } from '../../modes';
import { ProjectileSchema, type PlayerSchema } from '../schema/GameState';
import type { BuildingController } from './BuildingController';
import type { RoomRuntimeContext } from './types';

const MIN_ATTACK_INTERVAL_MS = 40;

interface PendingStrike {
  attackerId: string;
  weaponId: WeaponId;
  weaponStyle: WeaponStyle;
  comboStep: 1 | 2;
  aimYaw: number;
  aimPitch: number;
  resolveAtMs: number;
}

function computeMuzzleOrigin(
  player: PlayerSchema,
  aimYaw: number,
  socket: ProjectileSpawnSocket
): Vec3 {
  const fwdX = Math.sin(aimYaw);
  const fwdZ = Math.cos(aimYaw);
  const rightX = -Math.cos(aimYaw);
  const rightZ = Math.sin(aimYaw);

  let forwardOffset = 0.48;
  let lateralOffset = 0;
  if (socket === 'HandSocket.R') {
    lateralOffset = 0.24;
    forwardOffset = 0.42;
  } else if (socket === 'HandSocket.L') {
    lateralOffset = -0.24;
    forwardOffset = 0.42;
  }

  return {
    x: player.x + fwdX * forwardOffset + rightX * lateralOffset,
    y: player.y + 0.72,
    z: player.z + fwdZ * forwardOffset + rightZ * lateralOffset,
  };
}

function syncProjectileSchema(
  schema: ProjectileSchema,
  active: ActiveProjectileState
): void {
  schema.id = active.id;
  schema.definitionId = active.definitionId;
  schema.ownerId = active.ownerId;
  schema.x = active.x;
  schema.y = active.y;
  schema.z = active.z;
  schema.vx = active.vx;
  schema.vy = active.vy;
  schema.vz = active.vz;
  schema.createdAtMs = active.createdAtMs;
}

/**
 * Manages player combat cadence, weapon switching, pending attack strikes,
 * projectile simulation, hit resolution, and elimination events.
 */
export class CombatController {
  private nextProjectileSeq = 0;
  private readonly lastAttackAtMs = new Map<string, number>();
  private readonly playerCombatStates = new Map<string, CombatSlowdownState>();
  private readonly attackFacingLocks = new Map<string, { yaw: number; untilMs: number }>();
  private readonly latestAimByPlayer = new Map<
    string,
    { aimYaw: number; aimPitch: number }
  >();
  private readonly pendingStrikes: PendingStrike[] = [];
  private activeProjectiles: ActiveProjectileState[] = [];

  constructor(
    private readonly ctx: RoomRuntimeContext,
    private readonly building: BuildingController
  ) {}

  reset(): void {
    this.nextProjectileSeq = 0;
    this.lastAttackAtMs.clear();
    this.playerCombatStates.clear();
    this.attackFacingLocks.clear();
    this.latestAimByPlayer.clear();
    this.pendingStrikes.length = 0;
    this.activeProjectiles = [];
  }

  clearMatchState(): void {
    this.pendingStrikes.length = 0;
    this.activeProjectiles = [];
    this.ctx.state.projectiles.clear();
    this.attackFacingLocks.clear();
  }

  initPlayer(sessionId: string, weaponStyle: WeaponStyle = 'unarmed'): void {
    this.playerCombatStates.set(sessionId, createCombatSlowdownState(weaponStyle));
  }

  removePlayer(sessionId: string): void {
    this.lastAttackAtMs.delete(sessionId);
    this.playerCombatStates.delete(sessionId);
    this.attackFacingLocks.delete(sessionId);
    this.latestAimByPlayer.delete(sessionId);
    this.removePendingStrikesFor(sessionId);
  }

  resetPlayerCombat(sessionId: string, weaponStyle: WeaponStyle): void {
    const combatState = this.getOrCreateCombatState(sessionId, weaponStyle);
    combatState.activeStyle = weaponStyle;
    resetCombatSlowdownState(combatState);
  }

  getOrCreateCombatState(
    sessionId: string,
    fallbackStyle: WeaponStyle = 'unarmed'
  ): CombatSlowdownState {
    let state = this.playerCombatStates.get(sessionId);
    if (!state) {
      state = createCombatSlowdownState(fallbackStyle);
      this.playerCombatStates.set(sessionId, state);
    }
    return state;
  }

  stepMoveSpeedMultiplier(
    sessionId: string,
    fallbackStyle: WeaponStyle,
    dtSeconds: number
  ): number {
    return stepCombatSlowdown(
      this.getOrCreateCombatState(sessionId, fallbackStyle),
      dtSeconds
    );
  }

  recordLatestAim(sessionId: string, aimYaw: number, aimPitch?: number): void {
    const prev = this.latestAimByPlayer.get(sessionId);
    this.latestAimByPlayer.set(sessionId, {
      aimYaw,
      aimPitch: aimPitch ?? prev?.aimPitch ?? 0,
    });
  }

  resolveAttackFacingLock(sessionId: string, nowMs: number): number | undefined {
    const lock = this.attackFacingLocks.get(sessionId);
    if (!lock) {
      return undefined;
    }
    if (lock.untilMs <= nowMs) {
      this.attackFacingLocks.delete(sessionId);
      return undefined;
    }
    const liveAim = this.latestAimByPlayer.get(sessionId);
    if (liveAim) {
      lock.yaw = liveAim.aimYaw;
    }
    return lock.yaw;
  }

  handlePlayerWeapon(client: Client, payload: unknown): void {
    const player = this.ctx.state.players.get(client.sessionId);
    if (!player || typeof payload !== 'object' || payload === null) {
      return;
    }
    const record = payload as Partial<PlayerWeaponPayload>;
    if (!isWeaponId(record.weaponId)) {
      return;
    }
    const validatedWeaponId = sanitizeWeaponIdForClass(
      player.buildType,
      record.weaponId
    );
    const weaponDef = resolveWeaponDefinition(validatedWeaponId);
    player.weaponId = validatedWeaponId;
    player.weaponStyle = weaponDef.style;
    this.resetPlayerCombat(client.sessionId, weaponDef.style);
  }

  handlePlayerAttack(client: Client, payload: unknown): void {
    const state = this.ctx.state;
    const player = state.players.get(client.sessionId);
    if (!player || state.phase !== 'playing' || !player.alive) {
      return;
    }
    const now = Date.now();
    const lastAt = this.lastAttackAtMs.get(client.sessionId) ?? 0;
    if (now - lastAt < MIN_ATTACK_INTERVAL_MS) {
      return;
    }
    this.lastAttackAtMs.set(client.sessionId, now);

    const record =
      typeof payload === 'object' && payload !== null
        ? (payload as Partial<PlayerAttackPayload>)
        : {};
    const requestedWeaponId = isWeaponId(record.weaponId)
      ? record.weaponId
      : isWeaponStyle(record.weaponStyle)
        ? getDefaultWeaponIdForStyle(record.weaponStyle)
        : player.weaponId;
    const weaponId = sanitizeWeaponIdForClass(player.buildType, requestedWeaponId);
    const weaponDef = resolveWeaponDefinition(weaponId);
    const weaponStyle = weaponDef.style;
    player.weaponId = weaponId;
    player.weaponStyle = weaponStyle;

    const aimYaw =
      typeof record.aimYaw === 'number' && Number.isFinite(record.aimYaw)
        ? normalizeYaw(record.aimYaw)
        : player.rotationY;
    const aimPitch =
      typeof record.aimPitch === 'number' && Number.isFinite(record.aimPitch)
        ? Math.max(-0.6, Math.min(0.9, record.aimPitch))
        : 0;

    player.rotationY = aimYaw;
    this.latestAimByPlayer.set(client.sessionId, { aimYaw, aimPitch });

    const combatState = this.getOrCreateCombatState(client.sessionId, weaponStyle);
    const triggeredStep = triggerCombatAttack(combatState, weaponStyle, undefined, {
      bufferToleranceProgress: 0.06,
      cooldownToleranceSeconds: 0.055,
    });
    if (triggeredStep === null) {
      return;
    }

    const buffered = triggeredStep === 2 && combatState.bufferedNext;
    const stepSpec = getCombatAttackStep(weaponStyle, triggeredStep);
    const timeScale = stepSpec.timeScale > 0 ? stepSpec.timeScale : 1;
    const comboDelayMs = buffered
      ? getBufferedComboStartDelaySeconds(combatState) * 1000
      : 0;
    const releaseDelayMs =
      comboDelayMs + (stepSpec.delivery.releaseOffsetSeconds / timeScale) * 1000;
    const lockDurationMs = Math.max(
      comboDelayMs + (stepSpec.clipDurationSeconds / timeScale) * stepSpec.moveCancelProgress * 1000,
      releaseDelayMs + 140
    );
    this.attackFacingLocks.set(client.sessionId, {
      yaw: aimYaw,
      untilMs: this.ctx.getSimTimeMs() + lockDurationMs,
    });

    this.pendingStrikes.push({
      attackerId: client.sessionId,
      weaponId,
      weaponStyle,
      comboStep: triggeredStep,
      aimYaw,
      aimPitch,
      resolveAtMs: this.ctx.getSimTimeMs() + releaseDelayMs,
    });

    this.ctx.broadcastEvent(SERVER_EVENTS.PLAYER_ATTACK, {
      sessionId: client.sessionId,
      comboStep: triggeredStep,
      buffered,
      weaponStyle,
      weaponId,
      aimYaw,
      timestamp: now,
    });
  }

  spawnModeProjectile(params: SpawnProjectileParams): void {
    const def = getProjectileDefinition(params.definitionId);
    if (!def) {
      return;
    }
    this.nextProjectileSeq += 1;
    const projId = `proj_${this.nextProjectileSeq}`;
    const state = createProjectileState({
      id: projId,
      ownerId: params.ownerId,
      origin: params.origin,
      direction: params.direction,
      definition: def,
      createdAtMs: this.ctx.getSimTimeMs(),
      overrides:
        params.damageOverride !== undefined
          ? { baseDamage: params.damageOverride }
          : undefined,
    });
    this.activeProjectiles.push(state);
    const schema = new ProjectileSchema();
    syncProjectileSchema(schema, state);
    this.ctx.state.projectiles.set(projId, schema);
  }

  applyDamageToTarget(params: {
    attackerId: string;
    targetId: string;
    damage: number;
    hitX: number;
    hitY: number;
    hitZ: number;
    projectileDefinitionId?: string;
    weaponStyle?: WeaponStyle;
    weaponId?: WeaponId;
  }): void {
    const state = this.ctx.state;
    const roundedDamage = Math.max(1, Math.round(params.damage));
    const npcVictim = state.npcs.get(params.targetId);
    if (npcVictim) {
      if (!npcVictim.alive || npcVictim.role === 'defender') {
        return;
      }
      const nextHp = Math.max(0, npcVictim.hp - roundedDamage);
      npcVictim.hp = nextHp;
      const eliminated = nextHp === 0;

      this.ctx.broadcastEvent(SERVER_EVENTS.COMBAT_HIT, {
        attackerId: params.attackerId,
        targetId: npcVictim.id,
        targetKind: 'npc',
        damage: roundedDamage,
        remainingHp: nextHp,
        maxHp: npcVictim.maxHp,
        eliminated,
        hitX: params.hitX,
        hitY: params.hitY,
        hitZ: params.hitZ,
        projectileDefinitionId: params.projectileDefinitionId,
        weaponStyle: params.weaponStyle,
        weaponId: params.weaponId,
      });

      if (!eliminated) {
        return;
      }
      npcVictim.alive = false;
      npcVictim.action = 'downed';
      const attackerName =
        state.players.get(params.attackerId)?.name ??
        state.npcs.get(params.attackerId)?.name ??
        'Defenders';
      this.ctx.broadcastEvent(SERVER_EVENTS.COMBAT_ELIMINATED, {
        targetId: npcVictim.id,
        attackerId: params.attackerId,
        targetName: npcVictim.name,
        attackerName,
      });
      this.ctx
        .getModeHandler()
        .onNpcKilled?.(this.ctx.getModeContext(), npcVictim.id, params.attackerId);
      return;
    }

    const victim = state.players.get(params.targetId);
    if (!victim || !victim.alive) {
      return;
    }
    const nextHp = Math.max(0, victim.hp - roundedDamage);
    victim.hp = nextHp;
    const eliminated = nextHp === 0;

    this.ctx.broadcastEvent(SERVER_EVENTS.COMBAT_HIT, {
      attackerId: params.attackerId,
      targetId: params.targetId,
      targetKind: 'player',
      damage: roundedDamage,
      remainingHp: nextHp,
      maxHp: victim.maxHp,
      eliminated,
      hitX: params.hitX,
      hitY: params.hitY,
      hitZ: params.hitZ,
      projectileDefinitionId: params.projectileDefinitionId,
      weaponStyle: params.weaponStyle,
      weaponId: params.weaponId,
    });

    if (!eliminated) {
      return;
    }

    victim.alive = false;
    victim.action = 'downed';
    victim.vx = 0;
    victim.vz = 0;
    this.removePendingStrikesFor(victim.sessionId);
    this.resetPlayerCombat(victim.sessionId, victim.weaponStyle);

    const attacker = state.players.get(params.attackerId);
    const npcAttacker = state.npcs.get(params.attackerId);
    const attackerName = attacker?.name ?? npcAttacker?.name ?? 'Unknown';
    this.ctx.broadcastEvent(SERVER_EVENTS.COMBAT_ELIMINATED, {
      targetId: victim.sessionId,
      attackerId: params.attackerId,
      targetName: victim.name,
      attackerName,
    });
    this.ctx.broadcastSystemMessage(`${attackerName} downed ${victim.name}!`);
    this.ctx
      .getModeHandler()
      .onPlayerEliminated?.(
        this.ctx.getModeContext(),
        victim.sessionId,
        params.attackerId
      );
  }

  step(dtSeconds: number, nowMs: number): void {
    if (this.pendingStrikes.length === 0 && this.activeProjectiles.length === 0) {
      return;
    }

    const structures = this.building.collectStructureSnapshots();
    const targets = this.collectCombatantTargets();
    this.processPendingStrikes(nowMs, structures, targets);

    if (this.activeProjectiles.length === 0) {
      return;
    }

    const defenderProjectiles: ActiveProjectileState[] = [];
    const standardProjectiles: ActiveProjectileState[] = [];
    for (const proj of this.activeProjectiles) {
      if (this.ctx.state.npcs.get(proj.ownerId)?.role === 'defender') {
        defenderProjectiles.push(proj);
      } else {
        standardProjectiles.push(proj);
      }
    }

    const nextActive: ActiveProjectileState[] = [];
    const removedIds: string[] = [];
    const targetImpacts: Array<{
      ownerId: string;
      targetId: string;
      damage: number;
      hitPosition: Vec3;
      definitionId: string;
    }> = [];
    const envImpacts: Array<{
      projectileId: string;
      definitionId: string;
      surface: 'structure' | 'ground';
      hitPosition: Vec3;
    }> = [];

    const collisionIndex = this.ctx.getCollisionIndex();
    const projectileBoxes = collisionIndex.getProjectileBoxes();
    const projectileBoxGrid = collisionIndex.getProjectileBoxGrid();
    const mapProjectileBoxes = collisionIndex.getMapCollision().projectileBoxes;

    if (standardProjectiles.length > 0) {
      const stdResult = stepProjectileSimulation(
        standardProjectiles,
        structures,
        targets,
        dtSeconds,
        mapProjectileBoxes,
        projectileBoxes,
        projectileBoxGrid
      );
      nextActive.push(...stdResult.active);
      removedIds.push(...stdResult.removedIds);
      targetImpacts.push(...stdResult.targetImpacts);
      envImpacts.push(...stdResult.environmentImpacts);
    }

    if (defenderProjectiles.length > 0) {
      const defTargets = this.collectHostileNpcTargets();
      const defResult = stepProjectileSimulation(
        defenderProjectiles,
        structures,
        defTargets,
        dtSeconds,
        mapProjectileBoxes,
        projectileBoxes,
        projectileBoxGrid
      );
      nextActive.push(...defResult.active);
      removedIds.push(...defResult.removedIds);
      targetImpacts.push(...defResult.targetImpacts);
      envImpacts.push(...defResult.environmentImpacts);
    }

    this.activeProjectiles = nextActive;

    for (const removedId of removedIds) {
      this.ctx.state.projectiles.delete(removedId);
    }
    for (const envImpact of envImpacts) {
      this.ctx.broadcastEvent(SERVER_EVENTS.PROJECTILE_IMPACT, {
        projectileId: envImpact.projectileId,
        definitionId: envImpact.definitionId,
        surface: envImpact.surface,
        hitX: envImpact.hitPosition.x,
        hitY: envImpact.hitPosition.y,
        hitZ: envImpact.hitPosition.z,
      });
    }
    for (const impact of targetImpacts) {
      this.applyDamageToTarget({
        attackerId: impact.ownerId,
        targetId: impact.targetId,
        damage: impact.damage,
        hitX: impact.hitPosition.x,
        hitY: impact.hitPosition.y,
        hitZ: impact.hitPosition.z,
        projectileDefinitionId: impact.definitionId,
      });
    }
  }

  private removePendingStrikesFor(sessionId: string): void {
    for (let i = this.pendingStrikes.length - 1; i >= 0; i -= 1) {
      if (this.pendingStrikes[i].attackerId === sessionId) {
        this.pendingStrikes.splice(i, 1);
      }
    }
  }

  private collectHostileNpcTargets(): CombatantTarget[] {
    const out: CombatantTarget[] = [];
    this.ctx.state.npcs.forEach((npc) => {
      if (!npc.alive || npc.role === 'defender') {
        return;
      }
      const arch = getNpcArchetype(npc.archetypeId);
      out.push({
        id: npc.id,
        kind: 'npc',
        x: npc.x,
        y: npc.y,
        z: npc.z,
        radius: arch?.hitRadius ?? 0.52,
        height: arch?.hitHeight ?? 1.7,
        alive: npc.alive,
      });
    });
    return out;
  }

  private collectCombatantTargets(): CombatantTarget[] {
    const out: CombatantTarget[] = this.collectHostileNpcTargets();
    if (!this.ctx.getModeHandler().capabilities.allowPvp) {
      return out;
    }
    this.ctx.state.players.forEach((p) => {
      out.push({
        id: p.sessionId,
        kind: 'player',
        x: p.x,
        y: p.y,
        z: p.z,
        radius: PLAYER_HIT_RADIUS,
        height: PLAYER_HIT_HEIGHT,
        alive: p.alive,
      });
    });
    return out;
  }

  private processPendingStrikes(
    nowMs: number,
    structures: readonly StructureSnapshot[],
    targets: readonly CombatantTarget[]
  ): void {
    const collisionIndex = this.ctx.getCollisionIndex();
    const projectileBoxes = collisionIndex.getProjectileBoxes();
    const projectileBoxGrid = collisionIndex.getProjectileBoxGrid();
    const mapProjectileBoxes = collisionIndex.getMapCollision().projectileBoxes;

    for (let i = this.pendingStrikes.length - 1; i >= 0; i -= 1) {
      const strike = this.pendingStrikes[i];
      if (strike.resolveAtMs > nowMs) {
        continue;
      }
      this.pendingStrikes.splice(i, 1);

      const attacker = this.ctx.state.players.get(strike.attackerId);
      if (!attacker || !attacker.alive) {
        continue;
      }
      const liveAim = this.latestAimByPlayer.get(strike.attackerId);
      const releaseYaw = liveAim?.aimYaw ?? strike.aimYaw;
      const releasePitch = liveAim?.aimPitch ?? strike.aimPitch;
      attacker.rotationY = releaseYaw;

      const stepSpec = getCombatAttackStep(strike.weaponStyle, strike.comboStep);
      if (stepSpec.delivery.kind === 'melee') {
        const hits = resolveMeleeAttack(
          {
            id: attacker.sessionId,
            x: attacker.x,
            y: attacker.y,
            z: attacker.z,
            aimYaw: releaseYaw,
          },
          stepSpec.delivery,
          targets,
          structures,
          mapProjectileBoxes,
          projectileBoxGrid
        );
        for (const hit of hits) {
          this.applyDamageToTarget({
            attackerId: attacker.sessionId,
            targetId: hit.targetId,
            damage: hit.damage,
            hitX: hit.hitPosition.x,
            hitY: hit.hitPosition.y,
            hitZ: hit.hitPosition.z,
            weaponStyle: strike.weaponStyle,
            weaponId: strike.weaponId,
          });
        }
        continue;
      }

      const weaponDef = resolveWeaponDefinition(strike.weaponId, strike.weaponStyle);
      const def =
        (weaponDef.projectileId
          ? getProjectileDefinition(weaponDef.projectileId)
          : undefined) ??
        getProjectileDefinition(stepSpec.delivery.defaultProjectileId);
      if (!def) {
        continue;
      }
      this.nextProjectileSeq += 1;
      const projId = `proj_${this.nextProjectileSeq}`;
      const rawOrigin = computeMuzzleOrigin(
        attacker,
        releaseYaw,
        stepSpec.delivery.spawnSocket
      );
      const origin = clampMuzzleOriginToStructures(
        { x: attacker.x, y: rawOrigin.y, z: attacker.z },
        rawOrigin,
        projectileBoxes,
        projectileBoxGrid
      );
      const direction = computeAimDirectionFromYawPitch(releaseYaw, releasePitch);
      const state = createProjectileState({
        id: projId,
        ownerId: attacker.sessionId,
        origin,
        direction,
        definition: def,
        createdAtMs: nowMs,
      });
      this.activeProjectiles.push(state);
      const schema = new ProjectileSchema();
      syncProjectileSchema(schema, state);
      this.ctx.state.projectiles.set(projId, schema);
    }
  }
}
