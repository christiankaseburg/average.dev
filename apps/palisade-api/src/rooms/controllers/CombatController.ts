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
  getSkillDefinition,
  getStructureDefinition,
  isSkillId,
  isWeaponId,
  isWeaponStyle,
  normalizeYaw,
  resetCombatSlowdownState,
  resolveMeleeAttack,
  resolveWeaponDefinition,
  stepCombatSlowdown,
  stepProjectileSimulation,
  triggerCombatAttack,
  type ActiveProjectileState,
  type CombatSlowdownState,
  type CombatantTarget,
  type PlayerAttackPayload,
  type PlayerSkillPayload,
  type PlayerWeaponPayload,
  type ProjectileSpawnSocket,
  type SkillCastPolicy,
  type SkillId,
  type SkillMovementLockMode,
  type StructureSnapshot,
  type Vec3,
  type WeaponId,
  type WeaponStyle,
} from '@average.dev/palisade-shared';
import type { SpawnProjectileParams } from '../../modes';
import { ProjectileSchema, type PlayerSchema } from '../schema/GameState';
import type { BuildingController } from './BuildingController';
import { sanitizeWeaponForPlayer } from './applyPlayerBuild';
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

interface ActiveSkillCast {
  skillId: SkillId;
  policy: SkillCastPolicy;
  castEndsAtMs: number;
  aimTracksUntilMs: number;
  lockedAimYaw: number;
}

interface PendingSkillLaunch {
  casterId: string;
  skillId: SkillId;
  effectId: string;
  launchAtMs: number;
  maxRangeMeters: number;
  speedMetersPerSec: number;
  radiusMeters: number;
  damage: number;
  structureDamageMultiplier: number;
  knockbackSpeed: number;
  colorPrimary: string;
  colorSecondary: string;
}

interface PendingSkillImpact {
  casterId: string;
  skillId: SkillId;
  effectId: string;
  hitX: number;
  hitY: number;
  hitZ: number;
  radiusMeters: number;
  damage: number;
  structureDamageMultiplier: number;
  knockbackSpeed: number;
  colorPrimary: string;
  colorSecondary: string;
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
    { aimYaw: number; aimPitch: number; targetX?: number; targetZ?: number }
  >();
  private readonly lastAttackerByPlayer = new Map<
    string,
    { attackerId: string; atMs: number }
  >();
  private knockbackHandler: ((sessionId: string, vx: number, vz: number) => void) | null =
    null;
  private readonly pendingStrikes: PendingStrike[] = [];
  private readonly pendingSkillLaunches: PendingSkillLaunch[] = [];
  private readonly pendingSkillImpacts: PendingSkillImpact[] = [];
  private readonly skillCooldownUntilMs = new Map<string, number>();
  private readonly activeSkillCasts = new Map<string, ActiveSkillCast>();
  private activeProjectiles: ActiveProjectileState[] = [];

  setKnockbackHandler(
    handler: ((sessionId: string, vx: number, vz: number) => void) | null
  ): void {
    this.knockbackHandler = handler;
  }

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
    this.lastAttackerByPlayer.clear();
    this.pendingStrikes.length = 0;
    this.pendingSkillLaunches.length = 0;
    this.pendingSkillImpacts.length = 0;
    this.skillCooldownUntilMs.clear();
    this.activeSkillCasts.clear();
    this.activeProjectiles = [];
  }

  clearMatchState(): void {
    this.pendingStrikes.length = 0;
    this.pendingSkillLaunches.length = 0;
    this.pendingSkillImpacts.length = 0;
    this.activeSkillCasts.clear();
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
    this.lastAttackerByPlayer.delete(sessionId);
    this.skillCooldownUntilMs.delete(sessionId);
    this.activeSkillCasts.delete(sessionId);
    this.removePendingStrikesFor(sessionId);
    this.removePendingSkillActionsFor(sessionId);
  }

  resetPlayerCombat(sessionId: string, weaponStyle: WeaponStyle): void {
    const combatState = this.getOrCreateCombatState(sessionId, weaponStyle);
    combatState.activeStyle = weaponStyle;
    resetCombatSlowdownState(combatState);
    this.lastAttackAtMs.delete(sessionId);
    this.attackFacingLocks.delete(sessionId);
    this.skillCooldownUntilMs.delete(sessionId);
    this.activeSkillCasts.delete(sessionId);
    this.removePendingStrikesFor(sessionId);
    this.removePendingSkillActionsFor(sessionId);
  }

  clearPendingStrikesFor(sessionId: string): void {
    this.removePendingStrikesFor(sessionId);
    this.removePendingSkillActionsFor(sessionId);
    this.attackFacingLocks.delete(sessionId);
    this.activeSkillCasts.delete(sessionId);
  }

  getActiveSkillCast(sessionId: string, nowMs: number): ActiveSkillCast | null {
    const cast = this.activeSkillCasts.get(sessionId);
    if (!cast) {
      return null;
    }
    if (cast.castEndsAtMs <= nowMs) {
      this.activeSkillCasts.delete(sessionId);
      return null;
    }
    return cast;
  }

  isPlayerSkillCasting(sessionId: string, nowMs: number): boolean {
    return this.getActiveSkillCast(sessionId, nowMs) !== null;
  }

  isPlayerBasicActionBlocked(sessionId: string, nowMs: number): boolean {
    const cast = this.getActiveSkillCast(sessionId, nowMs);
    return cast !== null && cast.policy.blockBasicActions;
  }

  getSkillMovementConstraint(
    sessionId: string,
    nowMs: number
  ): { mode: SkillMovementLockMode; speedMultiplier: number } {
    const cast = this.getActiveSkillCast(sessionId, nowMs);
    if (!cast) {
      return { mode: 'free', speedMultiplier: 1 };
    }
    return {
      mode: cast.policy.movementMode,
      speedMultiplier:
        cast.policy.movementMode === 'slowed'
          ? Math.max(0.1, Math.min(1, cast.policy.moveSpeedMultiplier ?? 0.5))
          : cast.policy.movementMode === 'locked'
            ? 0
            : 1,
    };
  }

  resolveSkillAimLock(sessionId: string, nowMs: number): number | undefined {
    const cast = this.getActiveSkillCast(sessionId, nowMs);
    if (!cast || cast.policy.aimMode === 'free') {
      return undefined;
    }
    if (cast.policy.aimMode === 'until_launch' && nowMs < cast.aimTracksUntilMs) {
      const liveAim = this.latestAimByPlayer.get(sessionId);
      if (liveAim) {
        cast.lockedAimYaw = liveAim.aimYaw;
      }
    }
    return cast.lockedAimYaw;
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

  recordLatestAim(
    sessionId: string,
    aimYaw: number,
    aimPitch?: number,
    targetX?: number,
    targetZ?: number
  ): void {
    const prev = this.latestAimByPlayer.get(sessionId);
    this.latestAimByPlayer.set(sessionId, {
      aimYaw,
      aimPitch: aimPitch ?? prev?.aimPitch ?? 0,
      targetX:
        typeof targetX === 'number' && Number.isFinite(targetX)
          ? targetX
          : prev?.targetX,
      targetZ:
        typeof targetZ === 'number' && Number.isFinite(targetZ)
          ? targetZ
          : prev?.targetZ,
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
    const validatedWeaponId = sanitizeWeaponForPlayer(player, record.weaponId);
    const weaponDef = resolveWeaponDefinition(validatedWeaponId);
    player.weaponId = validatedWeaponId;
    player.weaponStyle = weaponDef.style;
    this.resetPlayerCombat(client.sessionId, weaponDef.style);
  }

  handlePlayerAttack(client: Client, payload: unknown): void {
    const state = this.ctx.state;
    const player = state.players.get(client.sessionId);
    if (
      !player ||
      state.phase !== 'playing' ||
      !player.alive ||
      player.spectating ||
      this.isPlayerBasicActionBlocked(client.sessionId, this.ctx.getSimTimeMs()) ||
      this.ctx
        .getModeHandler()
        .canPlayerAttack?.(this.ctx.getModeContext(), client.sessionId) === false
    ) {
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
    const weaponId = sanitizeWeaponForPlayer(player, requestedWeaponId);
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

  handlePlayerSkill(client: Client, payload: unknown): void {
    const state = this.ctx.state;
    const player = state.players.get(client.sessionId);
    if (
      !player ||
      state.phase !== 'playing' ||
      !player.alive ||
      player.spectating ||
      player.buildType !== 'mage' ||
      typeof payload !== 'object' ||
      payload === null ||
      this.ctx
        .getModeHandler()
        .canPlayerAttack?.(this.ctx.getModeContext(), client.sessionId) === false
    ) {
      return;
    }

    const record = payload as Partial<PlayerSkillPayload>;
    if (!isSkillId(record.skillId) || player.specialSkillId !== record.skillId) {
      return;
    }
    const skillDef = getSkillDefinition(record.skillId);
    if (!skillDef || skillDef.requiredClass !== player.buildType) {
      return;
    }

    const nowMs = this.ctx.getSimTimeMs();
    if (
      this.isPlayerBasicActionBlocked(client.sessionId, nowMs) ||
      nowMs < (this.skillCooldownUntilMs.get(client.sessionId) ?? 0)
    ) {
      return;
    }

    const aimYaw =
      typeof record.aimYaw === 'number' && Number.isFinite(record.aimYaw)
        ? normalizeYaw(record.aimYaw)
        : player.rotationY;
    const aimPitch =
      typeof record.aimPitch === 'number' && Number.isFinite(record.aimPitch)
        ? Math.max(-0.6, Math.min(0.9, record.aimPitch))
        : 0;

    let targetX = player.x + Math.sin(aimYaw) * 14;
    let targetZ = player.z + Math.cos(aimYaw) * 14;
    const hasExplicitTarget =
      typeof record.targetX === 'number' &&
      Number.isFinite(record.targetX) &&
      typeof record.targetZ === 'number' &&
      Number.isFinite(record.targetZ);
    if (hasExplicitTarget) {
      const dx = (record.targetX as number) - player.x;
      const dz = (record.targetZ as number) - player.z;
      const len = Math.hypot(dx, dz);
      if (len > 0.5) {
        const clamped = Math.min(skillDef.maxRangeMeters, len);
        targetX = player.x + (dx / len) * clamped;
        targetZ = player.z + (dz / len) * clamped;
      }
    }

    const policy = skillDef.castPolicy;
    const aimTrackingSeconds =
      policy.aimMode === 'until_launch'
        ? (policy.aimTrackingSeconds ?? skillDef.launchOffsetSeconds)
        : 0;

    player.rotationY = aimYaw;
    if (policy.movementMode === 'locked') {
      player.vx = 0;
      player.vz = 0;
      player.action = 'idle';
    }
    this.latestAimByPlayer.set(client.sessionId, {
      aimYaw,
      aimPitch,
      ...(hasExplicitTarget ? { targetX, targetZ } : {}),
    });
    this.removePendingStrikesFor(client.sessionId);
    this.activeSkillCasts.set(client.sessionId, {
      skillId: skillDef.id,
      policy,
      castEndsAtMs: nowMs + skillDef.castDurationSeconds * 1000,
      aimTracksUntilMs: nowMs + aimTrackingSeconds * 1000,
      lockedAimYaw: aimYaw,
    });
    this.skillCooldownUntilMs.set(
      client.sessionId,
      nowMs + skillDef.cooldownSeconds * 1000
    );

    this.pendingSkillLaunches.push({
      casterId: client.sessionId,
      skillId: skillDef.id,
      effectId: skillDef.impactVfxEffectId,
      launchAtMs: nowMs + skillDef.launchOffsetSeconds * 1000,
      maxRangeMeters: skillDef.maxRangeMeters,
      speedMetersPerSec: skillDef.projectileSpeedMetersPerSec,
      radiusMeters: skillDef.impactRadiusMeters,
      damage: skillDef.damage,
      structureDamageMultiplier: skillDef.structureDamageMultiplier,
      knockbackSpeed: skillDef.knockbackSpeed,
      colorPrimary: skillDef.colorPrimary,
      colorSecondary: skillDef.colorSecondary,
    });

    this.ctx.broadcastEvent(SERVER_EVENTS.PLAYER_SKILL_CAST, {
      sessionId: client.sessionId,
      skillId: skillDef.id,
      clipName: skillDef.clipName,
      effectId: skillDef.vfxEffectId,
      originX: player.x,
      originY: player.y,
      originZ: player.z,
      targetX,
      targetY: 0.05,
      targetZ,
      aimYaw,
      launchOffsetSeconds: skillDef.launchOffsetSeconds,
      castDurationSeconds: skillDef.castDurationSeconds,
      castPolicy: policy,
      impactRadiusMeters: skillDef.impactRadiusMeters,
      cooldownSeconds: skillDef.cooldownSeconds,
      colorPrimary: skillDef.colorPrimary,
      colorSecondary: skillDef.colorSecondary,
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
      const modeHandler = this.ctx.getModeHandler();
      const attackerPlayer = state.players.get(params.attackerId);
      const attackerNpc = state.npcs.get(params.attackerId);
      const attackerStruct = state.structures.get(params.attackerId);
      const attackerPos = attackerPlayer
        ? { x: attackerPlayer.x, y: attackerPlayer.y, z: attackerPlayer.z }
        : attackerNpc
          ? { x: attackerNpc.x, y: attackerNpc.y, z: attackerNpc.z }
          : attackerStruct
            ? { x: attackerStruct.x, y: 0, z: attackerStruct.z }
            : undefined;
      const mod = modeHandler.modifyIncomingNpcDamage
        ? modeHandler.modifyIncomingNpcDamage(
            this.ctx.getModeContext(),
            npcVictim,
            params.attackerId,
            roundedDamage,
            {
              isProjectile: Boolean(params.projectileDefinitionId),
              projectileDefinitionId: params.projectileDefinitionId,
              weaponStyle: params.weaponStyle,
              attackerPos,
            }
          )
        : { damage: roundedDamage, blocked: false };
      const finalDamage = Math.max(1, Math.round(mod.damage));
      const nextHp = Math.max(0, npcVictim.hp - finalDamage);
      npcVictim.hp = nextHp;
      const eliminated = nextHp === 0;

      this.ctx.broadcastEvent(SERVER_EVENTS.COMBAT_HIT, {
        attackerId: params.attackerId,
        targetId: npcVictim.id,
        targetKind: 'npc',
        damage: finalDamage,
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
        (attackerStruct ? 'Defense Tower' : 'Defenders');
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
    if (params.attackerId && params.attackerId !== victim.sessionId) {
      this.lastAttackerByPlayer.set(victim.sessionId, {
        attackerId: params.attackerId,
        atMs: Date.now(),
      });
    }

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
    if (
      this.pendingStrikes.length === 0 &&
      this.activeProjectiles.length === 0 &&
      this.pendingSkillLaunches.length === 0 &&
      this.pendingSkillImpacts.length === 0
    ) {
      return;
    }

    const structures = this.building.collectStructureSnapshots();
    const targets = this.collectCombatantTargets();
    this.processPendingStrikes(nowMs, structures, targets);
    this.processPendingSkillLaunches(nowMs);
    this.processPendingSkillImpacts(nowMs, structures, targets);

    if (this.activeProjectiles.length === 0) {
      return;
    }

    const defenderProjectiles: ActiveProjectileState[] = [];
    const hostileNpcProjectiles: ActiveProjectileState[] = [];
    const standardProjectiles: ActiveProjectileState[] = [];
    for (const proj of this.activeProjectiles) {
      const ownerNpc = this.ctx.state.npcs.get(proj.ownerId);
      const ownerStruct = this.ctx.state.structures.get(proj.ownerId);
      if (ownerNpc?.role === 'defender' || ownerStruct) {
        defenderProjectiles.push(proj);
      } else if (
        ownerNpc &&
        (ownerNpc.role === 'attacker' || ownerNpc.role === 'boss')
      ) {
        hostileNpcProjectiles.push(proj);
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
      knockbackVx?: number;
      knockbackVz?: number;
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
    const groundRadiusMeters = this.ctx.getActiveMap().voidFall?.deckRadiusMeters;

    if (standardProjectiles.length > 0) {
      const stdResult = stepProjectileSimulation(
        standardProjectiles,
        structures,
        targets,
        dtSeconds,
        mapProjectileBoxes,
        projectileBoxes,
        projectileBoxGrid,
        groundRadiusMeters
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
        projectileBoxGrid,
        groundRadiusMeters
      );
      nextActive.push(...defResult.active);
      removedIds.push(...defResult.removedIds);
      targetImpacts.push(...defResult.targetImpacts);
      envImpacts.push(...defResult.environmentImpacts);
    }

    if (hostileNpcProjectiles.length > 0) {
      const playerTargets: CombatantTarget[] = [];
      this.ctx.state.players.forEach((p) => {
        if (!p.alive || p.spectating) {
          return;
        }
        playerTargets.push({
          id: p.sessionId,
          kind: 'player',
          x: p.x,
          y: p.y,
          z: p.z,
          radius: PLAYER_HIT_RADIUS,
          height: PLAYER_HIT_HEIGHT,
          alive: true,
        });
      });
      const hostileResult = stepProjectileSimulation(
        hostileNpcProjectiles,
        structures,
        playerTargets,
        dtSeconds,
        mapProjectileBoxes,
        projectileBoxes,
        projectileBoxGrid,
        groundRadiusMeters
      );
      nextActive.push(...hostileResult.active);
      removedIds.push(...hostileResult.removedIds);
      targetImpacts.push(...hostileResult.targetImpacts);
      envImpacts.push(...hostileResult.environmentImpacts);

      const modeHandler = this.ctx.getModeHandler();
      if (modeHandler.onHostileProjectileImpact) {
        const modeCtx = this.ctx.getModeContext();
        for (const envImpact of hostileResult.environmentImpacts) {
          modeHandler.onHostileProjectileImpact(
            modeCtx,
            envImpact.projectileId,
            envImpact.definitionId,
            envImpact.hitPosition
          );
        }
        for (const hit of hostileResult.targetImpacts) {
          modeHandler.onHostileProjectileImpact(
            modeCtx,
            hit.ownerId,
            hit.definitionId,
            hit.hitPosition
          );
        }
      }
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
      if (this.knockbackHandler && this.ctx.state.players.has(impact.targetId)) {
        const kbSpeed =
          impact.definitionId === 'fire_arrow'
            ? 7.2
            : impact.definitionId === 'arcane_orb'
              ? 4.8
              : 3.5;
        const rawVx = impact.knockbackVx ?? 0;
        const rawVz = impact.knockbackVz ?? 0;
        const len = Math.hypot(rawVx, rawVz);
        if (len > 0.01) {
          this.knockbackHandler(
            impact.targetId,
            (rawVx / len) * kbSpeed,
            (rawVz / len) * kbSpeed
          );
        }
      }
    }
  }

  /**
   * Eliminates a player who fell below a floating arena's `voidFall.killY`.
   * Attributes the knockout to the most recent attacker within 5 seconds.
   */
  eliminatePlayerFromVoid(victimSessionId: string): void {
    const state = this.ctx.state;
    const victim = state.players.get(victimSessionId);
    if (!victim || !victim.alive || victim.spectating) {
      return;
    }

    const recent = this.lastAttackerByPlayer.get(victimSessionId);
    const attackerId =
      recent && Date.now() - recent.atMs <= 5000 ? recent.attackerId : 'void';
    this.lastAttackerByPlayer.delete(victimSessionId);

    victim.hp = 0;
    victim.alive = false;
    victim.action = 'downed';
    victim.vx = 0;
    victim.vz = 0;
    this.removePendingStrikesFor(victim.sessionId);
    this.resetPlayerCombat(victim.sessionId, victim.weaponStyle);

    const attackerName =
      state.players.get(attackerId)?.name ??
      state.npcs.get(attackerId)?.name ??
      'The Void';
    this.ctx.broadcastEvent(SERVER_EVENTS.COMBAT_ELIMINATED, {
      targetId: victim.sessionId,
      attackerId,
      targetName: victim.name,
      attackerName,
    });
    this.ctx.broadcastSystemMessage(
      attackerId === 'void'
        ? `${victim.name} fell into the cloud void!`
        : `${victim.name} was knocked into the cloud void by ${attackerName}!`
    );
    this.ctx
      .getModeHandler()
      .onPlayerEliminated?.(this.ctx.getModeContext(), victim.sessionId, attackerId);
  }

  private removePendingStrikesFor(sessionId: string): void {
    for (let i = this.pendingStrikes.length - 1; i >= 0; i -= 1) {
      if (this.pendingStrikes[i].attackerId === sessionId) {
        this.pendingStrikes.splice(i, 1);
      }
    }
  }

  private removePendingSkillActionsFor(sessionId: string): void {
    for (let i = this.pendingSkillLaunches.length - 1; i >= 0; i -= 1) {
      if (this.pendingSkillLaunches[i].casterId === sessionId) {
        this.pendingSkillLaunches.splice(i, 1);
      }
    }
    for (let i = this.pendingSkillImpacts.length - 1; i >= 0; i -= 1) {
      if (this.pendingSkillImpacts[i].casterId === sessionId) {
        this.pendingSkillImpacts.splice(i, 1);
      }
    }
  }

  private processPendingSkillLaunches(nowMs: number): void {
    for (let i = this.pendingSkillLaunches.length - 1; i >= 0; i -= 1) {
      const launch = this.pendingSkillLaunches[i];
      if (launch.launchAtMs > nowMs) {
        continue;
      }
      this.pendingSkillLaunches.splice(i, 1);

      const caster = this.ctx.state.players.get(launch.casterId);
      if (!caster || !caster.alive || caster.spectating) {
        continue;
      }

      const liveAim = this.latestAimByPlayer.get(launch.casterId);
      const aimYaw = liveAim?.aimYaw ?? caster.rotationY;
      let targetX = caster.x + Math.sin(aimYaw) * 14;
      let targetZ = caster.z + Math.cos(aimYaw) * 14;
      if (
        liveAim &&
        typeof liveAim.targetX === 'number' &&
        typeof liveAim.targetZ === 'number'
      ) {
        const dx = liveAim.targetX - caster.x;
        const dz = liveAim.targetZ - caster.z;
        const len = Math.hypot(dx, dz);
        if (len > 0.5) {
          const clamped = Math.min(launch.maxRangeMeters, len);
          targetX = caster.x + (dx / len) * clamped;
          targetZ = caster.z + (dz / len) * clamped;
        }
      }

      const dist = Math.hypot(targetX - caster.x, targetZ - caster.z);
      const travelSeconds = dist / Math.max(1, launch.speedMetersPerSec);
      caster.rotationY = aimYaw;
      const activeCast = this.activeSkillCasts.get(launch.casterId);
      if (activeCast) {
        activeCast.lockedAimYaw = aimYaw;
      }

      this.pendingSkillImpacts.push({
        casterId: launch.casterId,
        skillId: launch.skillId,
        effectId: launch.effectId,
        hitX: targetX,
        hitY: 0.05,
        hitZ: targetZ,
        radiusMeters: launch.radiusMeters,
        damage: launch.damage,
        structureDamageMultiplier: launch.structureDamageMultiplier,
        knockbackSpeed: launch.knockbackSpeed,
        colorPrimary: launch.colorPrimary,
        colorSecondary: launch.colorSecondary,
        resolveAtMs: nowMs + travelSeconds * 1000,
      });

      this.ctx.broadcastEvent(SERVER_EVENTS.PLAYER_SKILL_LAUNCH, {
        sessionId: launch.casterId,
        skillId: launch.skillId,
        originX: caster.x,
        originY: caster.y,
        originZ: caster.z,
        targetX,
        targetY: 0.05,
        targetZ,
        aimYaw,
        speedMetersPerSec: launch.speedMetersPerSec,
      });
    }
  }

  private processPendingSkillImpacts(
    nowMs: number,
    structures: readonly StructureSnapshot[],
    targets: readonly CombatantTarget[]
  ): void {
    for (let i = this.pendingSkillImpacts.length - 1; i >= 0; i -= 1) {
      const impact = this.pendingSkillImpacts[i];
      if (impact.resolveAtMs > nowMs) {
        continue;
      }
      this.pendingSkillImpacts.splice(i, 1);

      this.ctx.broadcastEvent(SERVER_EVENTS.PLAYER_SKILL_IMPACT, {
        sessionId: impact.casterId,
        skillId: impact.skillId,
        effectId: impact.effectId,
        hitX: impact.hitX,
        hitY: impact.hitY,
        hitZ: impact.hitZ,
        radiusMeters: impact.radiusMeters,
        colorPrimary: impact.colorPrimary,
        colorSecondary: impact.colorSecondary,
      });

      for (const target of targets) {
        if (!target.alive || target.id === impact.casterId) {
          continue;
        }
        const dx = target.x - impact.hitX;
        const dz = target.z - impact.hitZ;
        const dist = Math.hypot(dx, dz);
        if (dist > impact.radiusMeters + target.radius) {
          continue;
        }
        this.applyDamageToTarget({
          attackerId: impact.casterId,
          targetId: target.id,
          damage: impact.damage,
          hitX: target.x,
          hitY: target.y + 0.6,
          hitZ: target.z,
        });
        if (this.knockbackHandler && this.ctx.state.players.has(target.id)) {
          const dirX = dist > 0.01 ? dx / dist : Math.sin(0);
          const dirZ = dist > 0.01 ? dz / dist : 1;
          this.knockbackHandler(
            target.id,
            dirX * impact.knockbackSpeed,
            dirZ * impact.knockbackSpeed
          );
        }
      }

      if (this.ctx.getModeHandler().capabilities.allowBuilding) {
        const structureDamage = Math.round(
          impact.damage * impact.structureDamageMultiplier
        );
        for (const st of structures) {
          const def = getStructureDefinition(st.structureId);
          if (def?.isCenterBase) {
            continue;
          }
          if (Math.hypot(st.x - impact.hitX, st.z - impact.hitZ) <= impact.radiusMeters + 0.8) {
            this.building.damageStructure(st.id, structureDamage, impact.casterId);
          }
        }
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
      if (p.spectating) {
        return;
      }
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
          if (this.knockbackHandler && this.ctx.state.players.has(hit.targetId)) {
            const targetPlayer = this.ctx.state.players.get(hit.targetId);
            if (targetPlayer) {
              const dx = targetPlayer.x - attacker.x;
              const dz = targetPlayer.z - attacker.z;
              const len = Math.hypot(dx, dz) || 1;
              const kbSpeed = strike.weaponStyle === 'sword' ? 6.5 : 4.8;
              this.knockbackHandler(
                hit.targetId,
                (dx / len) * kbSpeed,
                (dz / len) * kbSpeed
              );
            }
          }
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
