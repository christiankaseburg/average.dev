import {
  DEFAULT_FEAST_MAP_ID,
  FEAST_CONFIG,
  FEAST_ITEMS,
  FEAST_MOVEMENT,
  PLAYER_RADIUS,
  canEatItem,
  canEatPlayer,
  createFeastColliders,
  feastEatRadius,
  feastPlayerEatBonus,
  feastScaleForScore,
  feastTierForScore,
  generateFeastItemPlacements,
  getFeastMap,
  pickRandomFeastPosition,
  triggerFeastDash,
  type FeastBody,
  type FeastItemKind,
  type FeastMapDefinition,
  type MinigameId,
  type OccupiedCircle,
} from '@average.dev/christmas-party-shared';
import type { EntityState, PlayerState } from '../../rooms/schema/PartyState';
import { addEntity } from '../common/entities';
import type { Minigame, MinigameContext } from '../Minigame';

const BONUS_DROP_POOL_SIZE = 6;
const BONUS_DROP_KINDS: readonly FeastItemKind[] = ['peppermint', 'ginger_cookie', 'marshmallow'];
const EATEN_ANIM_CAP_SECONDS = 2;

interface ItemRuntime {
  entity: EntityState;
  kind: FeastItemKind;
}

/**
 * Feast Square: eat tiered holiday treats scattered around the giant centerpiece Christmas tree
 * to grow bigger, dash past giants, grab Golden Stars, and swallow smaller rival players.
 */
export class FeastSquareMinigame implements Minigame {
  readonly id: MinigameId = 'feast_square';

  private readonly map: FeastMapDefinition;
  private readonly items = new Map<string, ItemRuntime>();
  private readonly eliminations: string[][] = [];
  private initialPlayers = 0;
  private nextDropAt: number = FEAST_CONFIG.dropIntervalSeconds;
  private dropCounter = 0;

  constructor(mapId: string = DEFAULT_FEAST_MAP_ID) {
    this.map = getFeastMap(mapId);
  }

  setup(ctx: MinigameContext): void {
    this.items.clear();
    this.eliminations.length = 0;
    this.nextDropAt = FEAST_CONFIG.dropIntervalSeconds;
    this.dropCounter = 0;

    ctx.sim.reset(createFeastColliders(this.map), FEAST_MOVEMENT);
    ctx.state.entities.clear();

    const placements = generateFeastItemPlacements(this.map, ctx.rng);
    for (const placement of placements) {
      this.spawnItem(ctx, placement.id, placement.kind, placement.x, placement.z, placement.rotY ?? 0);
    }

    const starPos =
      pickRandomFeastPosition(
        this.map,
        this.collectOccupied(ctx, false),
        FEAST_ITEMS.golden_star.radius,
        4.2,
        12.5,
        ctx.rng,
      ) ?? { x: 5.5, z: 0 };
    this.spawnItem(ctx, 'drop_star_0', 'golden_star', starPos.x, starPos.z, 0);

    const ids = ctx.participantIds();
    this.initialPlayers = ids.length;
    ids.forEach((sessionId, index) => {
      const player = ctx.state.players.get(sessionId);
      if (!player) return;
      ctx.sim.spawn(sessionId, this.map.spawns[index % this.map.spawns.length]);
      player.active = true;
      player.progress = 0;
      this.resetPlayerFeast(player);
    });
    ctx.sim.syncState();
  }

  step(ctx: MinigameContext, dt: number): void {
    const active = this.activeIds(ctx);
    this.handleDashes(ctx, active);
    this.tickItems(ctx, dt);
    this.maybeDropFestiveBonus(ctx);
    this.resolveItemPickups(ctx, active);
    this.resolvePlayerEats(ctx);
    this.syncFeastState(ctx);
  }

  private collectOccupied(ctx: MinigameContext, includePlayers: boolean): OccupiedCircle[] {
    const occupied: OccupiedCircle[] = [];
    for (const item of this.items.values()) {
      if (item.entity.state !== 'ready') continue;
      occupied.push({
        x: item.entity.x,
        z: item.entity.z,
        radius: FEAST_ITEMS[item.kind].radius,
      });
    }
    if (!includePlayers) return occupied;
    for (const sessionId of this.activeIds(ctx)) {
      const body = this.bodyOf(ctx, sessionId);
      if (!body) continue;
      occupied.push({
        x: body.x,
        z: body.z,
        radius: PLAYER_RADIUS * feastScaleForScore(body.feastScore) * 1.4,
      });
    }
    return occupied;
  }

  private spawnItem(
    ctx: MinigameContext,
    id: string,
    kind: FeastItemKind,
    x: number,
    z: number,
    rotY: number,
  ): ItemRuntime {
    const existing = this.items.get(id);
    if (existing) {
      existing.kind = kind;
      existing.entity.kind = kind;
      existing.entity.x = x;
      existing.entity.y = 0;
      existing.entity.z = z;
      existing.entity.rotY = rotY;
      existing.entity.state = 'ready';
      existing.entity.stateTimer = 0;
      return existing;
    }
    const entity = addEntity(ctx.state.entities, { id, kind, x, y: 0, z, rotY, state: 'ready' });
    const runtime: ItemRuntime = { entity, kind };
    this.items.set(id, runtime);
    return runtime;
  }

  private resetPlayerFeast(player: PlayerState): void {
    player.feast.score = 0;
    player.feast.tier = 1;
    player.feast.dashLeft = 0;
    player.feast.dashCooldownLeft = 0;
    player.feast.buffLeft = 0;
  }

  private bodyOf(ctx: MinigameContext, sessionId: string): FeastBody | undefined {
    return ctx.sim.bodies.get(sessionId) as FeastBody | undefined;
  }

  private activeIds(ctx: MinigameContext): string[] {
    return ctx.participantIds().filter((id) => ctx.state.players.get(id)?.active);
  }

  private handleDashes(ctx: MinigameContext, active: readonly string[]): void {
    for (const sessionId of active) {
      if (!ctx.sim.consumeAction(sessionId)) continue;
      const body = this.bodyOf(ctx, sessionId);
      if (!body) continue;
      if (triggerFeastDash(body, ctx.sim.now)) {
        ctx.emit({ type: 'feast_dash', sessionId });
      }
    }
  }

  private tickItems(ctx: MinigameContext, dt: number): void {
    let occupied: OccupiedCircle[] | null = null;
    for (const item of this.items.values()) {
      if (item.entity.state !== 'eaten') continue;
      item.entity.stateTimer += dt;
      const spec = FEAST_ITEMS[item.kind];
      if (spec.respawnSeconds !== null && item.entity.stateTimer >= spec.respawnSeconds) {
        if (!occupied) occupied = this.collectOccupied(ctx, true);
        const minCenter = spec.tier >= 4 ? 10.5 : spec.tier === 3 ? 6.5 : spec.tier === 2 ? 4.5 : 3.4;
        const point = pickRandomFeastPosition(this.map, occupied, spec.radius, minCenter, undefined, ctx.rng);
        if (point) {
          item.entity.x = point.x;
          item.entity.z = point.z;
          item.entity.rotY = ctx.rng() * Math.PI * 2;
          occupied.push({ x: point.x, z: point.z, radius: spec.radius });
        }
        item.entity.state = 'ready';
        item.entity.stateTimer = 0;
      } else if (spec.respawnSeconds === null && item.entity.stateTimer > EATEN_ANIM_CAP_SECONDS) {
        item.entity.stateTimer = EATEN_ANIM_CAP_SECONDS;
      }
    }
  }

  private maybeDropFestiveBonus(ctx: MinigameContext): void {
    if (ctx.elapsed < this.nextDropAt) return;
    this.nextDropAt += FEAST_CONFIG.dropIntervalSeconds;
    const occupied = this.collectOccupied(ctx, true);
    let spawned = 0;

    const star = this.items.get('drop_star_0');
    if (star && star.entity.state !== 'ready') {
      const point = pickRandomFeastPosition(
        this.map,
        occupied,
        FEAST_ITEMS.golden_star.radius,
        4.2,
        14,
        ctx.rng,
      );
      if (point) {
        this.spawnItem(ctx, 'drop_star_0', 'golden_star', point.x, point.z, 0);
        occupied.push({ x: point.x, z: point.z, radius: FEAST_ITEMS.golden_star.radius });
        spawned += 1;
      }
    }

    for (let i = 0; i < 3; i += 1) {
      const slot = this.dropCounter % BONUS_DROP_POOL_SIZE;
      this.dropCounter += 1;
      const kind = BONUS_DROP_KINDS[slot % BONUS_DROP_KINDS.length];
      const radius = FEAST_ITEMS[kind].radius;
      const point = pickRandomFeastPosition(this.map, occupied, radius, 3.4, 14, ctx.rng);
      if (!point) continue;
      this.spawnItem(ctx, `drop_bonus_${slot}`, kind, point.x, point.z, ctx.rng() * Math.PI * 2);
      occupied.push({ x: point.x, z: point.z, radius });
      spawned += 1;
    }

    if (spawned > 0) ctx.emit({ type: 'feast_drop', count: spawned });
  }

  private resolveItemPickups(ctx: MinigameContext, active: readonly string[]): void {
    for (const sessionId of active) {
      const body = this.bodyOf(ctx, sessionId);
      if (!body) continue;
      this.pickupItemsForPlayer(ctx, sessionId, body);
    }
  }

  private pickupItemsForPlayer(ctx: MinigameContext, sessionId: string, body: FeastBody): void {
    const eatRadius = feastEatRadius(body.feastScore, ctx.sim.now < body.buffUntil);
    for (const item of this.items.values()) {
      if (item.entity.state !== 'ready') continue;
      const spec = FEAST_ITEMS[item.kind];
      if (!canEatItem(body.feastScore, item.kind)) continue;
      const dist = Math.hypot(body.x - item.entity.x, body.z - item.entity.z);
      if (dist > eatRadius + spec.radius * 0.65) continue;

      item.entity.state = 'eaten';
      item.entity.stateTimer = 0;
      this.awardPoints(ctx, sessionId, body, spec.points);
      if (item.kind === 'golden_star') {
        body.buffUntil = ctx.sim.now + FEAST_CONFIG.starDuration;
        ctx.emit({ type: 'feast_star_buff', sessionId });
      }
      ctx.emit({
        type: 'feast_eat_item',
        sessionId,
        entityId: item.entity.id,
        kind: item.kind,
        tier: spec.tier,
        points: spec.points,
        eaterX: body.x,
        eaterZ: body.z,
      });
    }
  }

  private awardPoints(ctx: MinigameContext, sessionId: string, body: FeastBody, points: number): void {
    const prevTier = feastTierForScore(body.feastScore);
    body.feastScore += points;
    const nextTier = feastTierForScore(body.feastScore);
    if (nextTier > prevTier) {
      ctx.emit({ type: 'feast_tier_up', sessionId, tier: nextTier });
    }
  }

  private resolvePlayerEats(ctx: MinigameContext): void {
    if (ctx.elapsed < FEAST_CONFIG.pvpGraceSeconds) return;
    const active = this.activeIds(ctx);
    const eaten: string[] = [];

    for (let i = 0; i < active.length; i += 1) {
      for (let j = i + 1; j < active.length; j += 1) {
        const victimId = this.tryPairEat(ctx, active[i], active[j]);
        if (victimId && !eaten.includes(victimId)) eaten.push(victimId);
      }
    }
    if (eaten.length === 0) return;
    const placement = active.length - eaten.length + 1;
    for (const victimId of eaten) this.eliminate(ctx, victimId, placement);
    this.eliminations.push(eaten);
  }

  private tryPairEat(ctx: MinigameContext, idA: string, idB: string): string | null {
    const playerA = ctx.state.players.get(idA);
    const playerB = ctx.state.players.get(idB);
    const bodyA = this.bodyOf(ctx, idA);
    const bodyB = this.bodyOf(ctx, idB);
    if (!playerA?.active || !playerB?.active || !bodyA || !bodyB) return null;

    if (canEatPlayer(bodyA.feastScore, bodyB.feastScore, ctx.elapsed)) {
      return this.checkSwallow(ctx, idA, bodyA, idB, bodyB);
    }
    if (canEatPlayer(bodyB.feastScore, bodyA.feastScore, ctx.elapsed)) {
      return this.checkSwallow(ctx, idB, bodyB, idA, bodyA);
    }
    return null;
  }

  private checkSwallow(
    ctx: MinigameContext,
    eaterId: string,
    eater: FeastBody,
    victimId: string,
    victim: FeastBody,
  ): string | null {
    const reach =
      feastEatRadius(eater.feastScore, ctx.sim.now < eater.buffUntil) +
      PLAYER_RADIUS * feastScaleForScore(victim.feastScore) * 0.4;
    if (Math.hypot(eater.x - victim.x, eater.z - victim.z) > reach) return null;

    const bonus = feastPlayerEatBonus(victim.feastScore);
    this.awardPoints(ctx, eaterId, eater, bonus);
    const victimPlayer = ctx.state.players.get(victimId);
    if (victimPlayer) {
      victimPlayer.active = false;
      victimPlayer.anim = 'eliminated';
    }
    ctx.emit({ type: 'feast_eat_player', eaterId, victimId, points: bonus });
    return victimId;
  }

  private eliminate(ctx: MinigameContext, sessionId: string, placement: number): void {
    const player = ctx.state.players.get(sessionId);
    if (!player) return;
    player.active = false;
    player.anim = 'eliminated';
    ctx.emit({ type: 'eliminated', sessionId, placement });
  }

  private syncFeastState(ctx: MinigameContext): void {
    for (const sessionId of ctx.participantIds()) {
      const player = ctx.state.players.get(sessionId);
      const body = this.bodyOf(ctx, sessionId);
      if (!player || !body) continue;
      player.feast.score = body.feastScore;
      player.feast.tier = feastTierForScore(body.feastScore);
      player.feast.dashLeft = Math.max(0, body.dashUntil - ctx.sim.now);
      player.feast.dashCooldownLeft = Math.max(0, body.dashCooldownUntil - ctx.sim.now);
      player.feast.buffLeft = Math.max(0, body.buffUntil - ctx.sim.now);
      player.progress = Math.min(1, body.feastScore / 100);
    }
  }

  onPlayerLeave(ctx: MinigameContext, sessionId: string): void {
    const player = ctx.state.players.get(sessionId);
    if (!player?.active) return;
    const placement = this.activeIds(ctx).length;
    player.active = false;
    ctx.emit({ type: 'eliminated', sessionId, placement });
    this.eliminations.push([sessionId]);
  }

  isFinished(ctx: MinigameContext): boolean {
    if (ctx.elapsed >= this.map.matchDurationSeconds) return true;
    const active = this.activeIds(ctx).length;
    if (this.initialPlayers <= 1) return active === 0;
    return active <= 1;
  }

  getPlacements(ctx: MinigameContext): string[][] {
    const groups: string[][] = [];
    const survivors = this.activeIds(ctx).sort((a, b) => {
      const sa = ctx.state.players.get(a)?.feast.score ?? 0;
      const sb = ctx.state.players.get(b)?.feast.score ?? 0;
      return sb - sa;
    });
    for (const id of survivors) {
      const score = ctx.state.players.get(id)?.feast.score ?? 0;
      const lastGroup = groups.at(-1);
      const lastScore = lastGroup ? (ctx.state.players.get(lastGroup[0])?.feast.score ?? 0) : -1;
      if (lastGroup && lastScore === score) {
        lastGroup.push(id);
      } else {
        groups.push([id]);
      }
    }
    for (let i = this.eliminations.length - 1; i >= 0; i -= 1) {
      const group = this.eliminations[i].filter((id) => ctx.state.players.has(id));
      if (group.length > 0) groups.push(group);
    }
    return groups;
  }

  teardown(ctx: MinigameContext): void {
    ctx.state.entities.clear();
    this.items.clear();
  }
}
