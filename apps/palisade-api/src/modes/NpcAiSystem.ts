import {
  PLAYER_COLLISION_RADIUS,
  SERVER_EVENTS,
  buildDualPassFlowField,
  findEarliestBoxHit,
  findEarliestBoxHitInGrid,
  getNpcArchetype,
  getProjectileDefinition,
  getStructureDefinition,
  normalizeYaw,
  stepSweptCircleMovement,
  type CircleCollider2D,
  type FlowFieldResult,
  type NpcArchetypeDefinition,
  type SpatialBoxGrid,
  type StructureSnapshot,
  type Vec3,
  type WorldBox,
} from '@average.dev/palisade-shared';
import type { NpcSchema, PlayerSchema, StructureSchema } from '../rooms/schema/PalisadeState';
import type { GameModeContext } from './GameModeHandler';

interface PendingNpcHit {
  remainingSeconds: number;
  targetKind: 'player' | 'structure';
  targetId: string;
  damage: number;
}

interface PendingSpecialAttack {
  remainingWindupSeconds: number;
  centerX: number;
  centerY: number;
  centerZ: number;
  radiusMeters: number;
  damage: number;
  structureDamageMultiplier: number;
}

interface PendingTowerShot {
  remainingSeconds: number;
  targetNpcId: string;
  projectileId: string;
  origin: Vec3;
  fallbackTargetPos: Vec3;
  damageOverride: number;
}

interface NpcRuntimeData {
  attackCooldown: number;
  specialCooldown: number;
  deathTimer: number;
  aggroPlayerId: string | null;
  aggroGraceSeconds: number;
  towerStructureId: string | null;
  pendingHit: PendingNpcHit | null;
  pendingSpecial: PendingSpecialAttack | null;
  pendingShot: PendingTowerShot | null;
}

const DEATH_CORPSE_DURATION_SECONDS = 2.0;
const AGGRO_LOS_GRACE_SECONDS = 0.65;

function distanceToStructureAabb(
  x: number,
  z: number,
  structure: StructureSnapshot
): number {
  const def = getStructureDefinition(structure.structureId);
  const halfW = (def?.gridFootprint.widthCells ?? 1) * 0.5;
  const halfD = (def?.gridFootprint.depthCells ?? 1) * 0.5;
  const quarter = Math.round(Math.abs(structure.rotationY) / (Math.PI / 2)) % 2;
  const ex = quarter === 1 ? halfD : halfW;
  const ez = quarter === 1 ? halfW : halfD;
  const closestX = Math.max(structure.x - ex, Math.min(structure.x + ex, x));
  const closestZ = Math.max(structure.z - ez, Math.min(structure.z + ez, z));
  return Math.hypot(x - closestX, z - closestZ);
}

/**
 * Authoritative Survivor NPC AI system handling:
 * 1. Dual-pass flow-field maze navigation vs sealed-base gate/wall breaching
 * 2. Player proximity aggro & leash pursuit
 * 3. Boss special attack windup telegraphs & AoE resolution
 * 4. Wood Tower garrisoned archer targeting & 3D arrow firing over palisade walls
 */
export class NpcAiSystem {
  private readonly runtime = new Map<string, NpcRuntimeData>();
  private readonly towerToArcher = new Map<string, string>();
  private flowField: FlowFieldResult | null = null;
  private flowDirty = true;
  private flowUrgent = false;
  private flowRebuildCooldownSeconds = 0;

  reset(): void {
    this.runtime.clear();
    this.towerToArcher.clear();
    this.flowField = null;
    this.flowDirty = true;
    this.flowUrgent = false;
    this.flowRebuildCooldownSeconds = 0;
  }

  markFlowDirty(urgent = false): void {
    this.flowDirty = true;
    if (urgent) {
      this.flowUrgent = true;
    }
  }

  registerNpc(npcId: string, towerStructureId: string | null = null): void {
    this.runtime.set(npcId, {
      attackCooldown: 0.2,
      specialCooldown: 3.5,
      deathTimer: DEATH_CORPSE_DURATION_SECONDS,
      aggroPlayerId: null,
      aggroGraceSeconds: 0,
      towerStructureId,
      pendingHit: null,
      pendingSpecial: null,
      pendingShot: null,
    });
    if (towerStructureId) {
      this.towerToArcher.set(towerStructureId, npcId);
    }
  }

  unregisterNpc(npcId: string): void {
    const rt = this.runtime.get(npcId);
    if (rt?.towerStructureId) {
      this.towerToArcher.delete(rt.towerStructureId);
    }
    this.runtime.delete(npcId);
  }

  getArcherForTower(towerStructureId: string): string | undefined {
    return this.towerToArcher.get(towerStructureId);
  }

  onTowerPlaced(ctx: GameModeContext, structure: StructureSchema): void {
    const def = getStructureDefinition(structure.structureId);
    if (!def?.autoGarrison) {
      return;
    }
    if (this.towerToArcher.has(structure.id)) {
      return;
    }
    const archer = ctx.spawnNpc({
      archetypeId: def.autoGarrison.archetypeId,
      x: structure.x,
      y: def.autoGarrison.deckHeightMeters + 0.5,
      z: structure.z,
      rotationY: structure.rotationY,
    });
    if (archer) {
      this.registerNpc(archer.id, structure.id);
    }
  }

  onTowerRemoved(ctx: GameModeContext, structureId: string): void {
    const archerId = this.towerToArcher.get(structureId);
    if (!archerId) {
      return;
    }
    this.towerToArcher.delete(structureId);
    this.runtime.delete(archerId);
    ctx.removeNpc(archerId);
  }

  countAliveHostiles(ctx: GameModeContext): number {
    let count = 0;
    ctx.state.npcs.forEach((npc) => {
      if (npc.alive && (npc.role === 'attacker' || npc.role === 'boss')) {
        count += 1;
      }
    });
    return count;
  }

  step(ctx: GameModeContext, dtSeconds: number): void {
    const alivePlayers: PlayerSchema[] = [];
    ctx.state.players.forEach((p) => {
      if (p.alive) {
        alivePlayers.push(p);
      }
    });

    const hostiles: NpcSchema[] = [];
    const npcList: NpcSchema[] = [];
    ctx.state.npcs.forEach((npc) => {
      npcList.push(npc);
      if (npc.alive && (npc.role === 'attacker' || npc.role === 'boss')) {
        hostiles.push(npc);
      }
    });

    let solidBoxes: readonly WorldBox[] = [];
    let solidBoxGrid: SpatialBoxGrid | undefined;
    let mapCircles: readonly CircleCollider2D[] = [];
    let structureSnapshots: readonly StructureSnapshot[] = [];
    let structuresById: ReadonlyMap<string, StructureSnapshot> = new Map();

    if (hostiles.length > 0) {
      this.flowRebuildCooldownSeconds = Math.max(
        0,
        this.flowRebuildCooldownSeconds - dtSeconds
      );
      const mapCol = ctx.getMapCollision();
      structureSnapshots = ctx.collectStructureSnapshots();
      const shouldRebuildFlow =
        this.flowField === null ||
        (this.flowDirty && (this.flowUrgent || this.flowRebuildCooldownSeconds <= 0));
      if (shouldRebuildFlow) {
        this.flowField = buildDualPassFlowField({
          mapSize: ctx.map.playableSize,
          movementBoxes: mapCol.movementBoxes,
          movementCircles: mapCol.movementCircles,
          structures: structureSnapshots,
          resolveDefinition: getStructureDefinition,
        });
        this.flowDirty = false;
        this.flowUrgent = false;
        this.flowRebuildCooldownSeconds = 0.15;
      }

      solidBoxGrid = ctx.getSolidBoxGrid?.();
      if (!solidBoxGrid) {
        const structBoxes = ctx.getStructureColliders();
        solidBoxes =
          mapCol.movementBoxes.length > 0
            ? [...structBoxes, ...mapCol.movementBoxes]
            : structBoxes;
      }
      mapCircles = mapCol.movementCircles;
      const byId = new Map<string, StructureSnapshot>();
      for (const s of structureSnapshots) {
        byId.set(s.id, s);
      }
      structuresById = byId;
    }

    const toRemove: string[] = [];

    for (const npc of npcList) {
      let rt = this.runtime.get(npc.id);
      if (!rt) {
        this.registerNpc(npc.id);
        rt = this.runtime.get(npc.id);
      }
      if (!rt) {
        continue;
      }

      if (!npc.alive) {
        npc.action = 'downed';
        rt.deathTimer -= dtSeconds;
        if (rt.deathTimer <= 0 && (npc.role === 'attacker' || npc.role === 'boss')) {
          toRemove.push(npc.id);
        }
        continue;
      }

      const arch = getNpcArchetype(npc.archetypeId);
      if (!arch) {
        continue;
      }

      rt.attackCooldown = Math.max(0, rt.attackCooldown - dtSeconds);
      rt.specialCooldown = Math.max(0, rt.specialCooldown - dtSeconds);

      if (npc.role === 'defender') {
        this.stepDefenderNpc(ctx, npc, arch, rt, hostiles, dtSeconds);
        continue;
      }

      if (npc.role === 'attacker' || npc.role === 'boss') {
        this.stepHostileNpc(
          ctx,
          npc,
          arch,
          rt,
          alivePlayers,
          structuresById,
          structureSnapshots,
          solidBoxes,
          solidBoxGrid,
          mapCircles,
          hostiles,
          dtSeconds
        );
      }
    }

    for (const id of toRemove) {
      this.unregisterNpc(id);
      ctx.removeNpc(id);
    }
  }

  private stepDefenderNpc(
    ctx: GameModeContext,
    npc: NpcSchema,
    arch: NpcArchetypeDefinition,
    rt: NpcRuntimeData,
    hostiles: readonly NpcSchema[],
    dtSeconds: number
  ): void {
    // Resolve pending arrow launch
    if (rt.pendingShot) {
      rt.pendingShot.remainingSeconds -= dtSeconds;
      if (rt.pendingShot.remainingSeconds <= 0) {
        const shot = rt.pendingShot;
        rt.pendingShot = null;
        const target = ctx.state.npcs.get(shot.targetNpcId);
        const targetArch = target ? getNpcArchetype(target.archetypeId) : undefined;
        const aimY = target
          ? target.y - 0.5 + (targetArch?.hitHeight ?? 1.6) * 0.55
          : shot.fallbackTargetPos.y;
        const tx = target && target.alive ? target.x : shot.fallbackTargetPos.x;
        const tz = target && target.alive ? target.z : shot.fallbackTargetPos.z;
        const dx = tx - npc.x;
        const dz = tz - npc.z;
        const aimYaw = Math.atan2(dx, dz);
        npc.rotationY = aimYaw;
        const dirX = Math.sin(aimYaw);
        const dirZ = Math.cos(aimYaw);
        const parapetExit = 1.28 / Math.max(Math.abs(dirX), Math.abs(dirZ), 0.01);
        const muzzleDist = parapetExit + 0.14;
        const origin: Vec3 = {
          x: npc.x + dirX * muzzleDist,
          y: npc.y + 0.75,
          z: npc.z + dirZ * muzzleDist,
        };
        const projDx = tx - origin.x;
        const projDy = aimY - origin.y;
        const projDz = tz - origin.z;
        const horiz = Math.hypot(projDx, projDz);
        const projDef = getProjectileDefinition(shot.projectileId);
        const speed = projDef?.physics.speedMetersPerSec ?? 24;
        const gravity = projDef?.physics.gravityMetersPerSec2 ?? 6.5;
        const flightTime = horiz / Math.max(1, speed);
        const leadDy = projDy + 0.5 * gravity * flightTime * flightTime;
        const len = Math.hypot(projDx, leadDy, projDz) || 1;
        ctx.spawnProjectile({
          ownerId: npc.id,
          definitionId: shot.projectileId,
          origin,
          direction: { x: projDx / len, y: leadDy / len, z: projDz / len },
          damageOverride: shot.damageOverride,
        });
      }
    }

    // Acquire closest alive hostile in range (prioritizing threat nearest center Keep)
    let bestTarget: NpcSchema | null = null;
    let bestScore = Infinity;
    for (const enemy of hostiles) {
      if (!enemy.alive) {
        continue;
      }
      const distToTower = Math.hypot(enemy.x - npc.x, enemy.z - npc.z);
      if (distToTower > arch.attackRangeMeters) {
        continue;
      }
      const distToBase = Math.hypot(enemy.x, enemy.z);
      const score = distToBase * 0.7 + distToTower * 0.3;
      if (score < bestScore) {
        bestScore = score;
        bestTarget = enemy;
      }
    }

    if (!bestTarget) {
      npc.targetId = '';
      if (!rt.pendingShot) {
        npc.action = 'idle';
      }
      return;
    }

    const dx = bestTarget.x - npc.x;
    const dz = bestTarget.z - npc.z;
    npc.targetId = bestTarget.id;
    const nextYaw = Math.atan2(dx, dz);
    if (Math.abs(normalizeYaw(nextYaw - npc.rotationY)) > 0.03) {
      npc.rotationY = nextYaw;
    }

    if (rt.attackCooldown > 0 || !arch.projectileId) {
      if (!rt.pendingShot && rt.attackCooldown < arch.attackCooldownSeconds - 0.6) {
        npc.action = 'idle';
      }
      return;
    }

    npc.rotationY = nextYaw;
    rt.attackCooldown = arch.attackCooldownSeconds;
    npc.action = 'attack';
    const targetArch = getNpcArchetype(bestTarget.archetypeId);
    const dirX = Math.sin(npc.rotationY);
    const dirZ = Math.cos(npc.rotationY);
    const parapetExit = 1.28 / Math.max(Math.abs(dirX), Math.abs(dirZ), 0.01);
    const muzzleDist = parapetExit + 0.14;
    const muzzle: Vec3 = {
      x: npc.x + dirX * muzzleDist,
      y: npc.y + 0.75,
      z: npc.z + dirZ * muzzleDist,
    };
    rt.pendingShot = {
      remainingSeconds: arch.attackReleaseOffsetSeconds,
      targetNpcId: bestTarget.id,
      projectileId: arch.projectileId,
      origin: muzzle,
      fallbackTargetPos: {
        x: bestTarget.x,
        y: bestTarget.y - 0.5 + (targetArch?.hitHeight ?? 1.6) * 0.55,
        z: bestTarget.z,
      },
      damageOverride: arch.attackDamage,
    };
    ctx.broadcastEvent(SERVER_EVENTS.NPC_ATTACK, {
      npcId: npc.id,
      archetypeId: npc.archetypeId,
      targetId: bestTarget.id,
      aimYaw: npc.rotationY,
      clipName: arch.animations.attack,
    });
  }

  private stepHostileNpc(
    ctx: GameModeContext,
    npc: NpcSchema,
    arch: NpcArchetypeDefinition,
    rt: NpcRuntimeData,
    alivePlayers: readonly PlayerSchema[],
    structuresById: ReadonlyMap<string, StructureSnapshot>,
    allStructures: readonly StructureSnapshot[],
    solidBoxes: readonly WorldBox[],
    solidBoxGrid: SpatialBoxGrid | undefined,
    mapCircles: readonly CircleCollider2D[],
    hostiles: readonly NpcSchema[],
    dtSeconds: number
  ): void {
    // 1. Resolve pending boss special attack windup & AoE slam
    if (rt.pendingSpecial) {
      npc.action = 'special_attack';
      rt.pendingSpecial.remainingWindupSeconds -= dtSeconds;
      if (rt.pendingSpecial.remainingWindupSeconds <= 0) {
        const spec = rt.pendingSpecial;
        rt.pendingSpecial = null;
        this.resolveBossSpecialAoE(ctx, npc, spec, alivePlayers, allStructures);
      }
      return;
    }

    // 2. Resolve pending melee hit
    if (rt.pendingHit) {
      rt.pendingHit.remainingSeconds -= dtSeconds;
      if (rt.pendingHit.remainingSeconds <= 0) {
        const hit = rt.pendingHit;
        rt.pendingHit = null;
        if (hit.targetKind === 'player') {
          const target = ctx.state.players.get(hit.targetId);
          if (target && target.alive) {
            const dist = Math.hypot(target.x - npc.x, target.z - npc.z);
            if (dist <= arch.attackRangeMeters + PLAYER_COLLISION_RADIUS + 0.9) {
              ctx.damagePlayer(target.sessionId, hit.damage, npc.id, {
                x: target.x,
                y: target.y + 0.55,
                z: target.z,
              });
            }
          }
        } else {
          ctx.damageStructure(hit.targetId, hit.damage, npc.id);
        }
      }
    }

    // 3. Player proximity aggro check (with LOS grace window to prevent corner flicker)
    const aggroPlayer = this.resolveAggroPlayer(
      npc,
      arch,
      rt,
      alivePlayers,
      solidBoxes,
      solidBoxGrid,
      dtSeconds
    );

    // 4. Boss Special Attack trigger
    if (
      arch.specialAttack &&
      rt.specialCooldown <= 0 &&
      !rt.pendingHit &&
      this.hasTargetWithinRange(npc, arch.specialAttack.rangeMeters, aggroPlayer, allStructures)
    ) {
      const sa = arch.specialAttack;
      rt.specialCooldown = sa.cooldownSeconds;
      rt.attackCooldown = Math.max(rt.attackCooldown, sa.windupSeconds + 0.7);
      npc.action = 'special_attack';
      rt.pendingSpecial = {
        remainingWindupSeconds: sa.windupSeconds,
        centerX: npc.x,
        centerY: 0.05,
        centerZ: npc.z,
        radiusMeters: sa.radiusMeters,
        damage: sa.damage,
        structureDamageMultiplier: sa.structureDamageMultiplier,
      };
      ctx.broadcastEvent(SERVER_EVENTS.NPC_SPECIAL_ATTACK, {
        npcId: npc.id,
        archetypeId: npc.archetypeId,
        effectId: sa.shaderEffectId,
        clipName: sa.clipName,
        x: npc.x,
        y: 0.05,
        z: npc.z,
        radiusMeters: sa.radiusMeters,
        windupSeconds: sa.windupSeconds,
        durationSeconds: sa.durationSeconds,
        aimYaw: npc.rotationY,
        colorPrimary: sa.colorPrimary,
        colorSecondary: sa.colorSecondary,
      });
      return;
    }

    // 5. Pursue / attack aggroed player smoothly (no stop-start cooldown flicker)
    if (aggroPlayer) {
      const dx = aggroPlayer.x - npc.x;
      const dz = aggroPlayer.z - npc.z;
      const dist = Math.hypot(dx, dz);
      npc.targetId = aggroPlayer.sessionId;
      if (dist > 0.05) {
        npc.rotationY = Math.atan2(dx, dz);
      }

      const outerAttackRange = arch.attackRangeMeters + PLAYER_COLLISION_RADIUS;
      const innerStopRange = Math.max(
        arch.collisionRadius + PLAYER_COLLISION_RADIUS + 0.12,
        arch.attackRangeMeters * 0.72
      );

      // Start melee swing whenever in range and cooldown is ready
      if (rt.attackCooldown <= 0 && !rt.pendingHit && dist <= outerAttackRange) {
        rt.attackCooldown = arch.attackCooldownSeconds;
        npc.action = 'attack';
        rt.pendingHit = {
          remainingSeconds: arch.attackReleaseOffsetSeconds,
          targetKind: 'player',
          targetId: aggroPlayer.sessionId,
          damage: arch.attackDamage,
        };
        ctx.broadcastEvent(SERVER_EVENTS.NPC_ATTACK, {
          npcId: npc.id,
          archetypeId: npc.archetypeId,
          targetId: aggroPlayer.sessionId,
          aimYaw: npc.rotationY,
          clipName: arch.animations.attack,
        });
        return;
      }

      // During committed swing, step slightly forward if target is backing away
      if (rt.pendingHit) {
        npc.action = 'attack';
        if (dist > arch.attackRangeMeters * 0.85) {
          this.moveNpcAlong(
            npc,
            dx / Math.max(0.01, dist),
            dz / Math.max(0.01, dist),
            arch.moveSpeed * 0.35,
            arch.collisionRadius,
            ctx.map.playableSize,
            solidBoxes,
            solidBoxGrid,
            mapCircles,
            hostiles,
            alivePlayers,
            dtSeconds
          );
        }
        return;
      }

      // During cooldown, keep closing cleanly to innerStopRange instead of halting at outer edge
      if (dist <= innerStopRange) {
        npc.action = 'idle';
        return;
      }

      this.moveNpcAlong(
        npc,
        dx / Math.max(0.01, dist),
        dz / Math.max(0.01, dist),
        arch.moveSpeed,
        arch.collisionRadius,
        ctx.map.playableSize,
        solidBoxes,
        solidBoxGrid,
        mapCircles,
        hostiles,
        alivePlayers,
        dtSeconds
      );
      npc.action = 'move';
      return;
    }

    // 6. Follow dual-pass flow field (maze path OR breach path toward gate/wall/keep)
    const guidance = this.flowField!.sampleGuidance(npc.x, npc.z);
    const keep = allStructures.find((s) => getStructureDefinition(s.structureId)?.isCenterBase);
    let targetStructure: StructureSnapshot | undefined;

    if (guidance.blockingStructureId) {
      targetStructure = structuresById.get(guidance.blockingStructureId);
    }
    if (!targetStructure && keep) {
      targetStructure = keep;
    }

    // If within melee reach of our target blocking structure or the Keep, attack it!
    if (targetStructure) {
      const distToStruct = distanceToStructureAabb(npc.x, npc.z, targetStructure);
      const isDirectTarget =
        guidance.mode === 'breach' ||
        guidance.mode === 'at_goal' ||
        getStructureDefinition(targetStructure.structureId)?.isCenterBase;
      if (isDirectTarget && distToStruct <= arch.attackRangeMeters + arch.collisionRadius + 0.15) {
        const dx = targetStructure.x - npc.x;
        const dz = targetStructure.z - npc.z;
        npc.targetId = targetStructure.id;
        npc.rotationY = Math.atan2(dx, dz);
        if (rt.attackCooldown <= 0 && !rt.pendingHit) {
          rt.attackCooldown = arch.attackCooldownSeconds;
          npc.action = 'attack';
          rt.pendingHit = {
            remainingSeconds: arch.attackReleaseOffsetSeconds,
            targetKind: 'structure',
            targetId: targetStructure.id,
            damage: Math.max(1, Math.round(arch.attackDamage * arch.structureDamageMultiplier)),
          };
          ctx.broadcastEvent(SERVER_EVENTS.NPC_ATTACK, {
            npcId: npc.id,
            archetypeId: npc.archetypeId,
            targetId: targetStructure.id,
            aimYaw: npc.rotationY,
            clipName: arch.animations.attack,
          });
        } else if (!rt.pendingHit) {
          npc.action = 'idle';
        }
        return;
      }
    }

    // Also check if another destructible structure right in front is blocking movement in breach mode
    if (guidance.mode === 'breach') {
      const nearestStruct = this.findNearestDestructibleInReach(
        npc.x,
        npc.z,
        arch.attackRangeMeters + arch.collisionRadius,
        allStructures
      );
      if (nearestStruct) {
        npc.targetId = nearestStruct.id;
        npc.rotationY = Math.atan2(nearestStruct.x - npc.x, nearestStruct.z - npc.z);
        if (rt.attackCooldown <= 0 && !rt.pendingHit) {
          rt.attackCooldown = arch.attackCooldownSeconds;
          npc.action = 'attack';
          rt.pendingHit = {
            remainingSeconds: arch.attackReleaseOffsetSeconds,
            targetKind: 'structure',
            targetId: nearestStruct.id,
            damage: Math.max(1, Math.round(arch.attackDamage * arch.structureDamageMultiplier)),
          };
          ctx.broadcastEvent(SERVER_EVENTS.NPC_ATTACK, {
            npcId: npc.id,
            archetypeId: npc.archetypeId,
            targetId: nearestStruct.id,
            aimYaw: npc.rotationY,
            clipName: arch.animations.attack,
          });
        }
        return;
      }
    }

    npc.targetId = targetStructure?.id ?? '';
    if (Math.abs(guidance.dirX) > 1e-3 || Math.abs(guidance.dirZ) > 1e-3) {
      npc.rotationY = Math.atan2(guidance.dirX, guidance.dirZ);
      this.moveNpcAlong(
        npc,
        guidance.dirX,
        guidance.dirZ,
        arch.moveSpeed,
        arch.collisionRadius,
        ctx.map.playableSize,
        solidBoxes,
        solidBoxGrid,
        mapCircles,
        hostiles,
        alivePlayers,
        dtSeconds
      );
      if (!rt.pendingHit) {
        npc.action = 'move';
      }
    } else if (!rt.pendingHit) {
      npc.action = 'idle';
    }
  }

  private resolveAggroPlayer(
    npc: NpcSchema,
    arch: NpcArchetypeDefinition,
    rt: NpcRuntimeData,
    alivePlayers: readonly PlayerSchema[],
    solidBoxes: readonly WorldBox[],
    solidBoxGrid: SpatialBoxGrid | undefined,
    dtSeconds: number
  ): PlayerSchema | null {
    if (arch.aggroRadiusMeters <= 0 || alivePlayers.length === 0) {
      rt.aggroPlayerId = null;
      rt.aggroGraceSeconds = 0;
      return null;
    }

    const hasClearLos = (p: PlayerSchema): boolean => {
      const dist = Math.hypot(p.x - npc.x, p.z - npc.z);
      if (dist <= arch.attackRangeMeters + PLAYER_COLLISION_RADIUS + 0.5) {
        return true;
      }
      const start = { x: npc.x, y: 0.9, z: npc.z };
      const end = { x: p.x, y: 0.9, z: p.z };
      const hit = solidBoxGrid
        ? findEarliestBoxHitInGrid(start, end, solidBoxGrid)
        : findEarliestBoxHit(start, end, solidBoxes);
      return hit === null;
    };

    if (rt.aggroPlayerId) {
      const existing = alivePlayers.find((p) => p.sessionId === rt.aggroPlayerId);
      if (existing) {
        const dist = Math.hypot(existing.x - npc.x, existing.z - npc.z);
        if (dist <= arch.leashRadiusMeters) {
          if (hasClearLos(existing)) {
            rt.aggroGraceSeconds = AGGRO_LOS_GRACE_SECONDS;
            return existing;
          }
          rt.aggroGraceSeconds = Math.max(0, rt.aggroGraceSeconds - dtSeconds);
          if (rt.aggroGraceSeconds > 0) {
            return existing;
          }
        }
      }
      rt.aggroPlayerId = null;
      rt.aggroGraceSeconds = 0;
    }

    let best: PlayerSchema | null = null;
    let bestDist = arch.aggroRadiusMeters;
    for (const p of alivePlayers) {
      const dist = Math.hypot(p.x - npc.x, p.z - npc.z);
      if (dist <= bestDist && hasClearLos(p)) {
        bestDist = dist;
        best = p;
      }
    }
    rt.aggroPlayerId = best?.sessionId ?? null;
    rt.aggroGraceSeconds = best ? AGGRO_LOS_GRACE_SECONDS : 0;
    return best;
  }

  private hasTargetWithinRange(
    npc: NpcSchema,
    rangeMeters: number,
    aggroPlayer: PlayerSchema | null,
    structures: readonly StructureSnapshot[]
  ): boolean {
    if (aggroPlayer && Math.hypot(aggroPlayer.x - npc.x, aggroPlayer.z - npc.z) <= rangeMeters) {
      return true;
    }
    for (const s of structures) {
      if (distanceToStructureAabb(npc.x, npc.z, s) <= rangeMeters * 0.8) {
        return true;
      }
    }
    return false;
  }

  private resolveBossSpecialAoE(
    ctx: GameModeContext,
    npc: NpcSchema,
    spec: PendingSpecialAttack,
    alivePlayers: readonly PlayerSchema[],
    structures: readonly StructureSnapshot[]
  ): void {
    for (const p of alivePlayers) {
      if (Math.hypot(p.x - spec.centerX, p.z - spec.centerZ) <= spec.radiusMeters) {
        ctx.damagePlayer(p.sessionId, spec.damage, npc.id, {
          x: p.x,
          y: p.y + 0.6,
          z: p.z,
        });
      }
    }
    const structDmg = Math.max(1, Math.round(spec.damage * spec.structureDamageMultiplier));
    for (const s of structures) {
      if (distanceToStructureAabb(spec.centerX, spec.centerZ, s) <= spec.radiusMeters) {
        ctx.damageStructure(s.id, structDmg, npc.id);
      }
    }
  }

  private findNearestDestructibleInReach(
    x: number,
    z: number,
    reach: number,
    structures: readonly StructureSnapshot[]
  ): StructureSnapshot | null {
    let best: StructureSnapshot | null = null;
    let bestDist = reach;
    for (const s of structures) {
      const def = getStructureDefinition(s.structureId);
      if (!def || (s.interactionState === 'open' && def.interaction?.blocksMovementWhenOpen === false)) {
        continue;
      }
      const dist = distanceToStructureAabb(x, z, s);
      if (dist <= bestDist) {
        bestDist = dist;
        best = s;
      }
    }
    return best;
  }

  private moveNpcAlong(
    npc: NpcSchema,
    dirX: number,
    dirZ: number,
    moveSpeed: number,
    radius: number,
    mapSize: number,
    solidBoxes: readonly WorldBox[],
    solidBoxGrid: SpatialBoxGrid | undefined,
    mapCircles: readonly CircleCollider2D[],
    hostiles: readonly NpcSchema[],
    alivePlayers: readonly PlayerSchema[],
    dtSeconds: number
  ): void {
    const actors: CircleCollider2D[] = [];
    for (const other of hostiles) {
      if (other.id === npc.id || !other.alive) {
        continue;
      }
      const otherArch = getNpcArchetype(other.archetypeId);
      actors.push({
        id: other.id,
        x: other.x,
        z: other.z,
        radius: otherArch?.collisionRadius ?? 0.4,
      });
    }
    for (const p of alivePlayers) {
      actors.push({
        id: p.sessionId,
        x: p.x,
        z: p.z,
        radius: PLAYER_COLLISION_RADIUS,
      });
    }

    const half = mapSize / 2 - radius;
    const clamped = stepSweptCircleMovement(
      npc.x,
      npc.z,
      npc.x + dirX * moveSpeed * dtSeconds,
      npc.z + dirZ * moveSpeed * dtSeconds,
      radius,
      solidBoxes,
      actors,
      (cx, cz) => ({
        x: Math.max(-half, Math.min(half, cx)),
        z: Math.max(-half, Math.min(half, cz)),
      }),
      mapCircles,
      solidBoxGrid
    );
    npc.x = clamped.x;
    npc.z = clamped.z;
  }
}
