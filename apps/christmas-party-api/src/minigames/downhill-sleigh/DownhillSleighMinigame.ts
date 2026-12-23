import {
  DEFAULT_DOWNHILL_SLOPE_ID,
  DOWNHILL,
  ITEM_REGISTRY,
  NEVER,
  buildDownhillTrack,
  circleHitsSleigh,
  createDownhillColliders,
  createDownhillMovement,
  downhillBoostPads,
  downhillGridSpawns,
  downhillItemBoxes,
  downhillMovingHazardPos,
  getDownhillSlope,
  projectOnDownhill,
  rankRacers,
  stepDownhillSnowball,
  type BuiltDownhillTrack,
  type DownhillBody,
  type DownhillBoostPad,
  type DownhillMovingHazardConfig,
  type DownhillSlopeDefinition,
  type ItemId,
  type MinigameId,
} from '@average.dev/christmas-party-shared';
import { addEntity } from '../common/entities';
import {
  applyRacerHit,
  checkBellBumps,
  checkBoostPads,
  checkItemBoxes,
  cleanupOwnedProjectiles,
  createRacerItemState,
  resetRacerSchemaState,
  resolveItemRoll,
  stepItemBoxes,
  stepRacerSnowballs,
  stepRacerTraps,
  syncCommonRacerState,
  useRacerItem,
  type ItemBoxEntry,
  type RacerItemState,
  type SnowballEntry,
  type TrapEntry,
} from '../common/racingHelpers';
import type { EntityState } from '../../rooms/schema/PartyState';
import type { Minigame, MinigameContext } from '../Minigame';

interface DownhillRacerData extends RacerItemState {
  distance: number;
  finishRank: number | null;
  lastRampBoostSeen: number;
}

interface MovingHazardEntry {
  cfg: DownhillMovingHazardConfig;
  entity: EntityState;
}

/**
 * Downhill Sleigh: open start-to-finish alpine mountain race. Reuses shared item boxes,
 * boost pads, traps, snowballs, shields and golden bell mechanics from `racingHelpers.ts`.
 */
export class DownhillSleighMinigame implements Minigame {
  readonly id: MinigameId = 'downhill_sleigh';

  private def: DownhillSlopeDefinition = getDownhillSlope(DEFAULT_DOWNHILL_SLOPE_ID);
  private track: BuiltDownhillTrack = buildDownhillTrack(this.def);
  private pads: DownhillBoostPad[] = [];
  private readonly racers = new Map<string, DownhillRacerData>();
  private readonly finishOrder: string[] = [];
  private readonly boxes: ItemBoxEntry[] = [];
  private readonly hazards: MovingHazardEntry[] = [];
  private readonly traps: TrapEntry[] = [];
  private readonly balls: SnowballEntry[] = [];
  private firstFinishAt: number | null = null;
  private idCounter = 0;

  setup(ctx: MinigameContext): void {
    this.racers.clear();
    this.finishOrder.length = 0;
    this.boxes.length = 0;
    this.hazards.length = 0;
    this.traps.length = 0;
    this.balls.length = 0;
    this.firstFinishAt = null;
    this.idCounter = 0;

    this.def = getDownhillSlope(DEFAULT_DOWNHILL_SLOPE_ID);
    this.track = buildDownhillTrack(this.def);
    this.pads = downhillBoostPads(this.def, this.track);
    ctx.sim.reset(
      createDownhillColliders(this.def, this.track),
      createDownhillMovement(this.track, this.def.jumps)
    );
    ctx.state.entities.clear();

    for (const spawn of downhillItemBoxes(this.def, this.track)) {
      const entity = addEntity(ctx.state.entities, {
        id: spawn.id,
        kind: 'item_box',
        x: spawn.x,
        y: spawn.y,
        z: spawn.z,
        state: 'ready',
      });
      this.boxes.push({ spawn, entity, readyAt: 0 });
    }

    for (const cfg of this.def.movingHazards) {
      const p = downhillMovingHazardPos(this.track, cfg, 0);
      const entity = addEntity(ctx.state.entities, {
        id: cfg.id,
        kind: 'moving_hazard',
        x: p.x,
        y: p.y,
        z: p.z,
        rotY: p.heading,
        state: cfg.kind,
      });
      this.hazards.push({ cfg, entity });
    }

    const ids = ctx.participantIds();
    const spawns = downhillGridSpawns(this.track, ids.length);
    ids.forEach((sessionId, index) => {
      const player = ctx.state.players.get(sessionId);
      if (!player) return;
      ctx.sim.spawn(sessionId, spawns[index % spawns.length]);
      player.active = true;
      player.progress = 0;
      resetRacerSchemaState(player.racer);
      this.racers.set(sessionId, {
        ...createRacerItemState(),
        distance: 0,
        finishRank: null,
        lastRampBoostSeen: NEVER,
      });
    });
    ctx.sim.syncState();
  }

  private bodyOf(ctx: MinigameContext, sessionId: string): DownhillBody | undefined {
    return ctx.sim.bodies.get(sessionId) as DownhillBody | undefined;
  }

  private nextId(prefix: string): string {
    this.idCounter += 1;
    return `${prefix}_${this.idCounter}`;
  }

  /** Gives a racer an item directly (used by tests and debug tools). */
  grantItem(sessionId: string, item: ItemId): void {
    const racer = this.racers.get(sessionId);
    if (!racer) return;
    racer.item = item;
    racer.charges = ITEM_REGISTRY[item].charges;
  }

  step(ctx: MinigameContext, dt: number): void {
    const now = ctx.sim.now;
    const ids = ctx.participantIds().filter((id) => this.racers.has(id));
    const getRacer = (id: string) => this.racers.get(id);
    const getBody = (id: string) => this.bodyOf(ctx, id);
    const heightAt = (x: number, z: number) => projectOnDownhill(this.track, x, z).y;

    for (const id of ids) {
      const racer = this.racers.get(id) as DownhillRacerData;
      const body = this.bodyOf(ctx, id);
      if (!body || racer.finishedAt !== null) continue;
      const proj = projectOnDownhill(this.track, body.x, body.z, body.trackIndex);
      body.trackIndex = proj.index;
      racer.distance = proj.s;
    }
    this.updatePlaces(ctx, ids);

    for (const id of ids) {
      const racer = this.racers.get(id) as DownhillRacerData;
      const body = this.bodyOf(ctx, id);
      if (!body || racer.finishedAt !== null) continue;
      checkBoostPads(ctx, id, racer, body, this.pads);
      checkItemBoxes(ctx, id, racer, body, this.boxes);
      resolveItemRoll(ctx, id, racer, this.racers.size);
      if (ctx.sim.consumeAction(id)) {
        useRacerItem(ctx, id, racer, body, this.traps, this.balls, (p) => this.nextId(p), heightAt);
      }
      if (body.rampBoostAt > racer.lastRampBoostSeen) {
        racer.lastRampBoostSeen = body.rampBoostAt;
        ctx.emit({ type: 'boost', sessionId: id, kind: 'pad' });
      }
      checkBellBumps(ctx, id, body, ids, getRacer, getBody);
    }

    this.stepHazards(ctx, ids, now);
    stepItemBoxes(this.boxes, now);
    stepRacerTraps(ctx, ids, this.traps, getRacer, getBody);
    stepRacerSnowballs(
      ctx,
      dt,
      ids,
      this.balls,
      (ball, stepDt) => stepDownhillSnowball(ball, this.track, stepDt),
      getRacer,
      getBody
    );

    for (const id of ids) {
      const racer = this.racers.get(id) as DownhillRacerData;
      const body = this.bodyOf(ctx, id);
      if (body && racer.finishedAt === null) this.checkFinish(ctx, id, racer);
      this.syncRacerState(ctx, id, racer, body);
    }
  }

  private stepHazards(ctx: MinigameContext, ids: readonly string[], now: number): void {
    for (const h of this.hazards) {
      const p = downhillMovingHazardPos(this.track, h.cfg, now);
      h.entity.x = p.x;
      h.entity.y = p.y;
      h.entity.z = p.z;
      h.entity.rotY = p.heading;
      for (const id of ids) {
        const body = this.bodyOf(ctx, id);
        if (!body) continue;
        // Players who jump cleanly over a moving hazard avoid getting spun out.
        if (body.y >= p.y + h.cfg.height) continue;
        if (!circleHitsSleigh(p.x, p.z, h.cfg.radius - 0.1, body)) continue;
        applyRacerHit(ctx, id, this.racers.get(id), body, 'trap');
      }
    }
  }

  private updatePlaces(ctx: MinigameContext, ids: string[]): void {
    const ranked = rankRacers(
      ids.map((id) => {
        const racer = this.racers.get(id) as DownhillRacerData;
        return { id, distance: racer.distance, finishRank: racer.finishRank };
      })
    );
    ranked.forEach((id, index) => {
      const player = ctx.state.players.get(id);
      if (player) player.racer.place = index + 1;
    });
  }

  private checkFinish(ctx: MinigameContext, id: string, racer: DownhillRacerData): void {
    const player = ctx.state.players.get(id);
    if (!player || racer.distance < this.track.finishS) return;
    racer.finishedAt = ctx.elapsed;
    racer.finishRank = this.finishOrder.length + 1;
    this.finishOrder.push(id);
    if (this.firstFinishAt === null) this.firstFinishAt = ctx.elapsed;
    player.progress = 1;
    player.anim = 'celebrate';
    player.racer.finishTime = ctx.elapsed;
    player.racer.place = racer.finishRank;
    ctx.sim.freeze(id);
    ctx.emit({ type: 'finish', sessionId: id, placement: racer.finishRank });
  }

  private syncRacerState(
    ctx: MinigameContext,
    id: string,
    racer: DownhillRacerData,
    body: DownhillBody | undefined
  ): void {
    const player = ctx.state.players.get(id);
    if (!player || !body) return;
    player.racer.lap = 1;
    syncCommonRacerState(player.racer, racer, body, ctx.sim.now);
    if (racer.finishedAt === null) {
      player.progress = Math.min(1, Math.max(0, racer.distance / this.track.finishS));
    }
  }

  onPlayerLeave(ctx: MinigameContext, sessionId: string): void {
    this.racers.delete(sessionId);
    const index = this.finishOrder.indexOf(sessionId);
    if (index >= 0) this.finishOrder.splice(index, 1);
    cleanupOwnedProjectiles(ctx, sessionId, this.traps, this.balls);
    ctx.sim.remove(sessionId);
  }

  isFinished(ctx: MinigameContext): boolean {
    const ids = ctx.participantIds().filter((id) => this.racers.has(id));
    if (ids.length === 0) return true;
    if (ids.every((id) => this.racers.get(id)?.finishedAt !== null)) return true;
    if (ctx.elapsed >= DOWNHILL.matchCapSeconds) return true;
    return this.firstFinishAt !== null && ctx.elapsed - this.firstFinishAt >= DOWNHILL.finishGraceSeconds;
  }

  getPlacements(ctx: MinigameContext): string[][] {
    const groups: string[][] = this.finishOrder
      .filter((id) => ctx.state.players.has(id))
      .map((id) => [id]);
    const unfinished = ctx
      .participantIds()
      .filter((id) => this.racers.has(id) && this.racers.get(id)?.finishedAt === null)
      .sort((a, b) => (this.racers.get(b)?.distance ?? 0) - (this.racers.get(a)?.distance ?? 0));
    for (const id of unfinished) groups.push([id]);
    return groups;
  }

  teardown(ctx: MinigameContext): void {
    ctx.state.entities.clear();
    this.boxes.length = 0;
    this.hazards.length = 0;
    this.traps.length = 0;
    this.balls.length = 0;
  }
}
