import {
  DEFAULT_SLEIGH_TRACK_ID,
  ITEM_REGISTRY,
  NEVER,
  RACE,
  advanceLapProgress,
  buildTrack,
  createLapProgress,
  createSleighColliders,
  createSleighMovement,
  getSleighTrack,
  lapOf,
  projectOnTrack,
  raceDistance,
  rankRacers,
  sleighBoostPads,
  sleighGridSpawns,
  sleighItemBoxes,
  stepSnowball,
  type BuiltTrack,
  type ItemId,
  type LapProgress,
  type MinigameId,
  type SleighBody,
  type SleighBoostPad,
  type SleighTrackDefinition,
} from '@average.dev/christmas-party-shared';
import { addEntity } from '../common/entities';
import {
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
import type { Minigame, MinigameContext } from '../Minigame';

interface RacerData extends RacerItemState {
  lapProgress: LapProgress;
  distance: number;
  finishRank: number | null;
  lastDriftBoostSeen: number;
}

/**
 * Sleigh Race: laps around a looping snowy track. Presents give random Christmas items
 * (turbo, traps, snowballs, shield, bell). The server owns every outcome.
 */
export class SleighRaceMinigame implements Minigame {
  readonly id: MinigameId = 'sleigh_race';

  private def: SleighTrackDefinition = getSleighTrack(DEFAULT_SLEIGH_TRACK_ID);
  private track: BuiltTrack = buildTrack(this.def);
  private pads: SleighBoostPad[] = [];
  private readonly racers = new Map<string, RacerData>();
  private readonly finishOrder: string[] = [];
  private readonly boxes: ItemBoxEntry[] = [];
  private readonly traps: TrapEntry[] = [];
  private readonly balls: SnowballEntry[] = [];
  private firstFinishAt: number | null = null;
  private idCounter = 0;

  setup(ctx: MinigameContext): void {
    this.racers.clear();
    this.finishOrder.length = 0;
    this.boxes.length = 0;
    this.traps.length = 0;
    this.balls.length = 0;
    this.firstFinishAt = null;
    this.idCounter = 0;

    this.def = getSleighTrack(DEFAULT_SLEIGH_TRACK_ID);
    this.track = buildTrack(this.def);
    this.pads = sleighBoostPads(this.def, this.track);
    ctx.sim.reset(createSleighColliders(this.def, this.track), createSleighMovement(this.track));
    ctx.state.entities.clear();

    for (const spawn of sleighItemBoxes(this.def, this.track)) {
      const entity = addEntity(ctx.state.entities, {
        id: spawn.id,
        kind: 'item_box',
        x: spawn.x,
        z: spawn.z,
        state: 'ready',
      });
      this.boxes.push({ spawn, entity, readyAt: 0 });
    }

    const ids = ctx.participantIds();
    const spawns = sleighGridSpawns(this.track, ids.length);
    ids.forEach((sessionId, index) => {
      const player = ctx.state.players.get(sessionId);
      if (!player) return;
      ctx.sim.spawn(sessionId, spawns[index % spawns.length]);
      player.active = true;
      player.progress = 0;
      resetRacerSchemaState(player.racer);
      this.racers.set(sessionId, {
        ...createRacerItemState(),
        lapProgress: createLapProgress(),
        distance: 0,
        finishRank: null,
        lastDriftBoostSeen: NEVER,
      });
    });
    ctx.sim.syncState();
  }

  private bodyOf(ctx: MinigameContext, sessionId: string): SleighBody | undefined {
    return ctx.sim.bodies.get(sessionId) as SleighBody | undefined;
  }

  private nextId(prefix: string): string {
    this.idCounter += 1;
    return `${prefix}_${this.idCounter}`;
  }

  step(ctx: MinigameContext, dt: number): void {
    const now = ctx.sim.now;
    const ids = ctx.participantIds().filter((id) => this.racers.has(id));
    const getRacer = (id: string) => this.racers.get(id);
    const getBody = (id: string) => this.bodyOf(ctx, id);

    for (const id of ids) {
      const racer = this.racers.get(id) as RacerData;
      const body = this.bodyOf(ctx, id);
      if (!body || racer.finishedAt !== null) continue;
      this.updateProgress(ctx, id, racer, body);
    }
    this.updatePlaces(ctx, ids);

    for (const id of ids) {
      const racer = this.racers.get(id) as RacerData;
      const body = this.bodyOf(ctx, id);
      if (!body || racer.finishedAt !== null) continue;
      checkBoostPads(ctx, id, racer, body, this.pads);
      checkItemBoxes(ctx, id, racer, body, this.boxes);
      resolveItemRoll(ctx, id, racer, this.racers.size);
      if (ctx.sim.consumeAction(id)) {
        useRacerItem(ctx, id, racer, body, this.traps, this.balls, (p) => this.nextId(p));
      }
      this.emitDriftBoost(ctx, id, racer, body);
      checkBellBumps(ctx, id, body, ids, getRacer, getBody);
    }
    stepItemBoxes(this.boxes, now);
    stepRacerTraps(ctx, ids, this.traps, getRacer, getBody);
    stepRacerSnowballs(
      ctx,
      dt,
      ids,
      this.balls,
      (ball, stepDt) => stepSnowball(ball, this.track, stepDt),
      getRacer,
      getBody
    );
    for (const id of ids) {
      const racer = this.racers.get(id) as RacerData;
      const body = this.bodyOf(ctx, id);
      if (body && racer.finishedAt === null) this.checkFinish(ctx, id, racer);
      this.syncRacerState(ctx, id, racer, body);
    }
  }

  private updateProgress(ctx: MinigameContext, id: string, racer: RacerData, body: SleighBody): void {
    const proj = projectOnTrack(this.track, body.x, body.z, body.trackIndex);
    body.trackIndex = proj.index;
    const newLap = advanceLapProgress(racer.lapProgress, this.track, proj.s);
    if (newLap !== null && newLap >= 2 && newLap <= this.def.laps) {
      ctx.emit({ type: 'lap', sessionId: id, lap: newLap, final: newLap === this.def.laps });
    }
    racer.distance = raceDistance(racer.lapProgress, this.track, proj.s);
  }

  private updatePlaces(ctx: MinigameContext, ids: string[]): void {
    const ranked = rankRacers(
      ids.map((id) => {
        const racer = this.racers.get(id) as RacerData;
        return { id, distance: racer.distance, finishRank: racer.finishRank };
      })
    );
    ranked.forEach((id, index) => {
      const player = ctx.state.players.get(id);
      if (player) player.racer.place = index + 1;
    });
  }

  /** Gives a racer an item directly (used by tests and future bots/debug tools). */
  grantItem(sessionId: string, item: ItemId): void {
    const racer = this.racers.get(sessionId);
    if (!racer) return;
    racer.item = item;
    racer.charges = ITEM_REGISTRY[item].charges;
  }

  private emitDriftBoost(ctx: MinigameContext, id: string, racer: RacerData, body: SleighBody): void {
    if (body.driftBoostAt > racer.lastDriftBoostSeen) {
      racer.lastDriftBoostSeen = body.driftBoostAt;
      ctx.emit({ type: 'boost', sessionId: id, kind: 'drift' });
    }
  }

  private checkFinish(ctx: MinigameContext, id: string, racer: RacerData): void {
    const player = ctx.state.players.get(id);
    if (!player || lapOf(racer.lapProgress, this.track.shape.sectors) <= this.def.laps) return;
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
    racer: RacerData,
    body: SleighBody | undefined
  ): void {
    const player = ctx.state.players.get(id);
    if (!player || !body) return;
    const laps = this.def.laps;
    player.racer.lap = Math.min(laps, Math.max(0, lapOf(racer.lapProgress, this.track.shape.sectors)));
    syncCommonRacerState(player.racer, racer, body, ctx.sim.now);
    if (racer.finishedAt === null) {
      const total = laps * this.track.length;
      player.progress = Math.min(1, Math.max(0, racer.distance / total));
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
    if (ctx.elapsed >= RACE.matchCapSeconds) return true;
    return this.firstFinishAt !== null && ctx.elapsed - this.firstFinishAt >= RACE.finishGraceSeconds;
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
    this.traps.length = 0;
    this.balls.length = 0;
  }
}
