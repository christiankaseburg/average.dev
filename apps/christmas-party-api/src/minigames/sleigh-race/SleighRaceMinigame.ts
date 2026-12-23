import {
  DEFAULT_SLEIGH_TRACK_ID,
  ITEMS,
  ITEM_REGISTRY,
  NEVER,
  RACE,
  SLEIGH,
  advanceLapProgress,
  applyBoost,
  buildTrack,
  circleHitsSleigh,
  createLapProgress,
  createSleighColliders,
  createSleighMovement,
  createSnowball,
  getSleighTrack,
  isBoosting,
  isInvincible,
  isSpinning,
  lapOf,
  projectOnTrack,
  raceDistance,
  rankRacers,
  rollItem,
  sleighBoostPads,
  sleighGridSpawns,
  sleighItemBoxes,
  spinOut,
  stepSnowball,
  type BuiltTrack,
  type ItemId,
  type LapProgress,
  type MinigameId,
  type SleighBody,
  type SleighBoostPad,
  type SleighItemBoxSpawn,
  type SleighTrackDefinition,
  type Snowball,
} from '@average.dev/christmas-party-shared';
import { addEntity } from '../common/entities';
import type { EntityState } from '../../rooms/schema/PartyState';
import type { Minigame, MinigameContext } from '../Minigame';

interface RacerData {
  lapProgress: LapProgress;
  distance: number;
  finishRank: number | null;
  finishedAt: number | null;
  item: ItemId | 'rolling' | '';
  charges: number;
  rollEndsAt: number;
  shieldUntil: number;
  padCooldownUntil: Map<string, number>;
  lastDriftBoostSeen: number;
}

interface TrapData {
  id: string;
  ownerId: string;
  x: number;
  z: number;
  placedAt: number;
  entity: EntityState;
}

interface BallData {
  ball: Snowball;
  entity: EntityState;
}

interface BoxData {
  spawn: SleighItemBoxSpawn;
  entity: EntityState;
  readyAt: number;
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
  private readonly boxes: BoxData[] = [];
  private readonly traps: TrapData[] = [];
  private readonly balls: BallData[] = [];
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
      this.resetRacerState(player.racer);
      this.racers.set(sessionId, this.newRacer());
    });
    ctx.sim.syncState();
  }

  private newRacer(): RacerData {
    return {
      lapProgress: createLapProgress(),
      distance: 0,
      finishRank: null,
      finishedAt: null,
      item: '',
      charges: 0,
      rollEndsAt: 0,
      shieldUntil: NEVER,
      padCooldownUntil: new Map(),
      lastDriftBoostSeen: NEVER,
    };
  }

  private resetRacerState(racer: MinigameContext['state']['players'] extends Map<string, infer P> ? P extends { racer: infer R } ? R : never : never): void {
    racer.lap = 0;
    racer.place = 0;
    racer.item = '';
    racer.itemCharges = 0;
    racer.speed = 0;
    racer.driftDir = 0;
    racer.driftCharge = 0;
    racer.boostLeft = 0;
    racer.boostPower = 0;
    racer.spinLeft = 0;
    racer.invincibleLeft = 0;
    racer.shieldLeft = 0;
    racer.bellLeft = 0;
    racer.finishTime = 0;
    racer.steer = 0;
    racer.kickX = 0;
    racer.kickZ = 0;
  }

  private bodyOf(ctx: MinigameContext, sessionId: string): SleighBody | undefined {
    return ctx.sim.bodies.get(sessionId) as SleighBody | undefined;
  }

  step(ctx: MinigameContext, dt: number): void {
    void dt;
    const now = ctx.sim.now;
    const ids = ctx.participantIds().filter((id) => this.racers.has(id));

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
      this.checkPads(ctx, id, racer, body);
      this.checkItemBoxes(ctx, id, racer, body);
      this.resolveRoll(ctx, id, racer);
      if (ctx.sim.consumeAction(id)) this.useItem(ctx, id, racer, body);
      this.emitDriftBoost(ctx, id, racer, body);
      this.bellBump(ctx, id, body, ids);
    }
    this.stepBoxes(now);
    this.stepTraps(ctx, ids);
    this.stepBalls(ctx, dt, ids);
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

  private checkPads(ctx: MinigameContext, id: string, racer: RacerData, body: SleighBody): void {
    const now = ctx.sim.now;
    if (isSpinning(body, now)) return;
    for (const pad of this.pads) {
      if ((racer.padCooldownUntil.get(pad.id) ?? 0) > now) continue;
      if (Math.hypot(body.x - pad.x, body.z - pad.z) > ITEMS.padRadius) continue;
      racer.padCooldownUntil.set(pad.id, now + 1.5);
      applyBoost(body, now, ITEMS.padSeconds, ITEMS.padPower);
      ctx.emit({ type: 'boost', sessionId: id, kind: 'pad' });
    }
  }

  private checkItemBoxes(ctx: MinigameContext, id: string, racer: RacerData, body: SleighBody): void {
    if (racer.item !== '') return;
    const now = ctx.sim.now;
    for (const box of this.boxes) {
      if (box.entity.state !== 'ready') continue;
      if (Math.hypot(body.x - box.spawn.x, body.z - box.spawn.z) > ITEMS.boxPickupRadius + SLEIGH.radius * 0.5) continue;
      box.entity.state = 'hidden';
      box.readyAt = now + ITEMS.boxRespawnSeconds;
      racer.item = 'rolling';
      racer.rollEndsAt = now + ITEMS.rollSeconds;
      ctx.emit({ type: 'item_pickup', sessionId: id, entityId: box.spawn.id });
      return;
    }
  }

  private stepBoxes(now: number): void {
    for (const box of this.boxes) {
      if (box.entity.state === 'hidden' && now >= box.readyAt) box.entity.state = 'ready';
    }
  }

  private resolveRoll(ctx: MinigameContext, id: string, racer: RacerData): void {
    if (racer.item !== 'rolling' || ctx.sim.now < racer.rollEndsAt) return;
    const player = ctx.state.players.get(id);
    const place = player?.racer.place ?? 0;
    const item = rollItem(place, this.racers.size, ctx.rng);
    racer.item = item;
    racer.charges = ITEM_REGISTRY[item].charges;
    ctx.emit({ type: 'item_ready', sessionId: id, item });
  }

  private useItem(ctx: MinigameContext, id: string, racer: RacerData, body: SleighBody): void {
    const now = ctx.sim.now;
    if (racer.item === '' || racer.item === 'rolling' || isSpinning(body, now)) return;
    const item = racer.item;
    ctx.emit({ type: 'item_use', sessionId: id, item });
    switch (item) {
      case 'candy_turbo':
      case 'triple_turbo':
        applyBoost(body, now, ITEMS.turboSeconds, ITEMS.turboPower);
        ctx.emit({ type: 'boost', sessionId: id, kind: 'turbo' });
        break;
      case 'present_trap':
        this.dropTrap(ctx, id, body);
        break;
      case 'snowball':
        this.throwSnowball(ctx, id, body);
        break;
      case 'frosty_shield':
        racer.shieldUntil = now + ITEMS.shieldSeconds;
        break;
      case 'golden_bell':
        body.bellUntil = now + ITEMS.bellSeconds;
        ctx.emit({ type: 'boost', sessionId: id, kind: 'bell' });
        break;
      default:
        break;
    }
    racer.charges -= 1;
    if (racer.charges <= 0) {
      racer.item = '';
      racer.charges = 0;
    }
  }

  /** Gives a racer an item directly (used by tests and future bots/debug tools). */
  grantItem(sessionId: string, item: ItemId): void {
    const racer = this.racers.get(sessionId);
    if (!racer) return;
    racer.item = item;
    racer.charges = ITEM_REGISTRY[item].charges;
  }

  private nextId(prefix: string): string {
    this.idCounter += 1;
    return `${prefix}_${this.idCounter}`;
  }

  private dropTrap(ctx: MinigameContext, ownerId: string, body: SleighBody): void {
    const mine = this.traps.filter((t) => t.ownerId === ownerId);
    if (mine.length >= ITEMS.trapMaxPerPlayer) this.removeTrap(ctx, mine[0]);
    const id = this.nextId('trap');
    const x = body.x - Math.sin(body.faceY) * (SLEIGH.radius + ITEMS.trapDropBehind);
    const z = body.z - Math.cos(body.faceY) * (SLEIGH.radius + ITEMS.trapDropBehind);
    const entity = addEntity(ctx.state.entities, { id, kind: 'trap', x, z, rotY: body.faceY });
    this.traps.push({ id, ownerId, x, z, placedAt: ctx.sim.now, entity });
  }

  private removeTrap(ctx: MinigameContext, trap: TrapData): void {
    ctx.state.entities.delete(trap.id);
    const index = this.traps.indexOf(trap);
    if (index >= 0) this.traps.splice(index, 1);
  }

  private throwSnowball(ctx: MinigameContext, ownerId: string, body: SleighBody): void {
    const id = this.nextId('ball');
    const ball = createSnowball(id, ownerId, body);
    const entity = addEntity(ctx.state.entities, { id, kind: 'snowball', x: ball.x, z: ball.z, rotY: ball.heading });
    this.balls.push({ ball, entity });
  }

  private stepTraps(ctx: MinigameContext, ids: string[]): void {
    const now = ctx.sim.now;
    for (const trap of [...this.traps]) {
      if (now - trap.placedAt > ITEMS.trapLifeSeconds) {
        this.removeTrap(ctx, trap);
        continue;
      }
      for (const id of ids) {
        const body = this.bodyOf(ctx, id);
        if (!body) continue;
        // The owner is safe for a moment so they can't hit their own drop.
        if (id === trap.ownerId && now - trap.placedAt < 1.5) continue;
        if (!circleHitsSleigh(trap.x, trap.z, ITEMS.trapRadius, body)) continue;
        if (this.hit(ctx, id, body, 'trap')) {
          this.removeTrap(ctx, trap);
          break;
        }
      }
    }
  }

  private stepBalls(ctx: MinigameContext, dt: number, ids: string[]): void {
    for (const data of [...this.balls]) {
      stepSnowball(data.ball, this.track, dt);
      data.entity.x = data.ball.x;
      data.entity.z = data.ball.z;
      data.entity.rotY = data.ball.heading;
      let spent = data.ball.age > ITEMS.snowballLifeSeconds;
      for (const id of ids) {
        if (spent || id === data.ball.ownerId) continue;
        const body = this.bodyOf(ctx, id);
        if (!body || !circleHitsSleigh(data.ball.x, data.ball.z, ITEMS.snowballRadius, body)) continue;
        this.hit(ctx, id, body, 'snowball');
        spent = true;
      }
      if (spent) {
        ctx.state.entities.delete(data.ball.id);
        this.balls.splice(this.balls.indexOf(data), 1);
      }
    }
  }

  private bellBump(ctx: MinigameContext, id: string, body: SleighBody, ids: string[]): void {
    if (ctx.sim.now >= body.bellUntil) return;
    for (const other of ids) {
      if (other === id) continue;
      const target = this.bodyOf(ctx, other);
      if (!target || !circleHitsSleigh(body.x, body.z, ITEMS.bellBumpRadius - SLEIGH.radius, target)) continue;
      this.hit(ctx, other, target, 'bell');
    }
  }

  /** Applies a hit. Returns true when the source was "used up" (hit landed or was blocked). */
  private hit(ctx: MinigameContext, id: string, body: SleighBody, source: 'trap' | 'snowball' | 'bell'): boolean {
    const now = ctx.sim.now;
    const racer = this.racers.get(id);
    if (!racer || racer.finishedAt !== null) return false;
    if (now < racer.shieldUntil) {
      racer.shieldUntil = NEVER;
      body.invincibleUntil = Math.max(body.invincibleUntil, now + 0.6);
      ctx.emit({ type: 'shield_block', sessionId: id });
      return true;
    }
    if (isInvincible(body, now)) return false;
    spinOut(body, now);
    ctx.emit({ type: 'spinout', sessionId: id, source });
    return true;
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

  private syncRacerState(ctx: MinigameContext, id: string, racer: RacerData, body: SleighBody | undefined): void {
    const player = ctx.state.players.get(id);
    if (!player || !body) return;
    const now = ctx.sim.now;
    const state = player.racer;
    const laps = this.def.laps;
    state.lap = Math.min(laps, Math.max(0, lapOf(racer.lapProgress, this.track.shape.sectors)));
    state.item = racer.item;
    state.itemCharges = racer.charges;
    state.speed = body.speed;
    state.steer = body.steer;
    state.kickX = body.kickX;
    state.kickZ = body.kickZ;
    state.driftDir = body.driftDir;
    state.driftCharge = body.driftCharge;
    state.boostLeft = isBoosting(body, now) ? body.boostUntil - now : 0;
    state.boostPower = isBoosting(body, now) ? body.boostPower : 0;
    state.spinLeft = Math.max(0, body.spinUntil - now);
    state.invincibleLeft = Math.max(0, body.invincibleUntil - now);
    state.shieldLeft = Math.max(0, racer.shieldUntil - now);
    state.bellLeft = Math.max(0, body.bellUntil - now);
    if (racer.finishedAt === null) {
      const total = laps * this.track.length;
      player.progress = Math.min(1, Math.max(0, racer.distance / total));
    }
  }

  onPlayerLeave(ctx: MinigameContext, sessionId: string): void {
    this.racers.delete(sessionId);
    const index = this.finishOrder.indexOf(sessionId);
    if (index >= 0) this.finishOrder.splice(index, 1);
    for (const trap of this.traps.filter((t) => t.ownerId === sessionId)) this.removeTrap(ctx, trap);
    for (const data of this.balls.filter((b) => b.ball.ownerId === sessionId)) {
      ctx.state.entities.delete(data.ball.id);
      this.balls.splice(this.balls.indexOf(data), 1);
    }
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
    const groups: string[][] = this.finishOrder.filter((id) => ctx.state.players.has(id)).map((id) => [id]);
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
