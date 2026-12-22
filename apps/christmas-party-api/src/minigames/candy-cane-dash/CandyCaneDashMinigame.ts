import {
  CANDY_CANE_DASH,
  CANDY_CHECKPOINTS,
  CANDY_PRESENTS,
  CANDY_SWEEPERS,
  allCandyHazards,
  candyStartSpawns,
  checkpointIndexFor,
  createCandyColliders,
  hazardHitsBody,
  hazardPushOrigin,
  isKnocked,
  knockDown,
  sweeperAngle,
  presentX,
  teleportBody,
  type HazardShape,
  type MinigameId,
} from '@average.dev/christmas-party-shared';
import { addEntity } from '../common/entities';
import type { EntityState } from '../../rooms/schema/PartyState';
import type { Minigame, MinigameContext } from '../Minigame';

interface RacerProgress {
  checkpoint: number;
  maxDistance: number;
  finishedAt: number | null;
  respawnAt: number | null;
}

/**
 * Candy Cane Dash: race down a candy course past swinging ornament sweepers, sliding presents and
 * bumper snowmen. Hazards knock players down; falling off respawns at the last checkpoint.
 */
export class CandyCaneDashMinigame implements Minigame {
  readonly id: MinigameId = 'candy_cane_dash';

  private readonly racers = new Map<string, RacerProgress>();
  /** Session ids in finishing order. */
  private readonly finishOrder: string[] = [];
  private readonly sweeperEntities = new Map<string, EntityState>();
  private readonly presentEntities = new Map<string, EntityState>();
  private firstFinishAt: number | null = null;

  setup(ctx: MinigameContext): void {
    this.racers.clear();
    this.finishOrder.length = 0;
    this.firstFinishAt = null;
    this.sweeperEntities.clear();
    this.presentEntities.clear();

    ctx.sim.reset(createCandyColliders());
    ctx.state.entities.clear();

    for (const cfg of CANDY_SWEEPERS) {
      const entity = addEntity(ctx.state.entities, {
        id: cfg.id,
        kind: 'sweeper',
        x: cfg.x,
        z: cfg.z,
        rotY: sweeperAngle(cfg, 0),
      });
      this.sweeperEntities.set(cfg.id, entity);
    }
    for (const cfg of CANDY_PRESENTS) {
      const entity = addEntity(ctx.state.entities, {
        id: cfg.id,
        kind: 'present',
        x: presentX(cfg, 0),
        z: cfg.z,
      });
      this.presentEntities.set(cfg.id, entity);
    }

    const spawns = candyStartSpawns();
    ctx.participantIds().forEach((sessionId, index) => {
      const player = ctx.state.players.get(sessionId);
      if (!player) return;
      ctx.sim.spawn(sessionId, spawns[index % spawns.length]);
      player.active = true;
      player.progress = 0;
      this.racers.set(sessionId, { checkpoint: 0, maxDistance: 0, finishedAt: null, respawnAt: null });
    });
    ctx.sim.syncState();
  }

  step(ctx: MinigameContext, dt: number): void {
    void dt;
    const t = ctx.elapsed;
    this.updateEntities(t);
    const hazards = allCandyHazards(t);

    for (const sessionId of ctx.participantIds()) {
      const racer = this.racers.get(sessionId);
      const body = ctx.sim.bodies.get(sessionId);
      const player = ctx.state.players.get(sessionId);
      if (!racer || !body || !player || racer.finishedAt !== null) continue;

      this.handleRespawn(ctx, sessionId, racer);
      if (racer.respawnAt === null) {
        this.applyHazards(ctx, sessionId, hazards);
        this.updateCheckpoint(ctx, sessionId, racer);
        this.checkFinish(ctx, sessionId, racer);
      }
      racer.maxDistance = Math.max(racer.maxDistance, -body.z);
      if (racer.finishedAt === null) {
        player.progress = Math.min(1, Math.max(0, racer.maxDistance / -CANDY_CANE_DASH.finishZ));
      }
    }
  }

  private updateEntities(t: number): void {
    for (const cfg of CANDY_SWEEPERS) {
      const entity = this.sweeperEntities.get(cfg.id);
      if (entity) entity.rotY = sweeperAngle(cfg, t);
    }
    for (const cfg of CANDY_PRESENTS) {
      const entity = this.presentEntities.get(cfg.id);
      if (entity) entity.x = presentX(cfg, t);
    }
  }

  private applyHazards(ctx: MinigameContext, sessionId: string, hazards: HazardShape[]): void {
    const body = ctx.sim.bodies.get(sessionId);
    if (!body || isKnocked(body, ctx.sim.now)) return;
    for (const hazard of hazards) {
      if (!hazardHitsBody(hazard, body)) continue;
      const origin = hazardPushOrigin(hazard, body);
      knockDown(body, ctx.sim.now, origin.x, origin.z);
      ctx.emit({ type: 'knockdown', sessionId, source: hazard.id });
      return;
    }
  }

  private updateCheckpoint(ctx: MinigameContext, sessionId: string, racer: RacerProgress): void {
    const body = ctx.sim.bodies.get(sessionId);
    if (!body || !body.grounded || body.y < -1) return;
    const index = checkpointIndexFor(body.z);
    if (index > racer.checkpoint) {
      racer.checkpoint = index;
      ctx.emit({ type: 'checkpoint', sessionId, index });
    }
  }

  private handleRespawn(ctx: MinigameContext, sessionId: string, racer: RacerProgress): void {
    const body = ctx.sim.bodies.get(sessionId);
    if (!body) return;
    if (racer.respawnAt === null && body.y < CANDY_CANE_DASH.killY) {
      racer.respawnAt = ctx.elapsed + CANDY_CANE_DASH.respawnDelaySeconds;
      return;
    }
    if (racer.respawnAt !== null && ctx.elapsed >= racer.respawnAt) {
      const cp = CANDY_CHECKPOINTS[racer.checkpoint];
      teleportBody(body, cp.spawnX, 0.2, cp.spawnZ, Math.PI);
      racer.respawnAt = null;
      ctx.emit({ type: 'respawn', sessionId });
    }
  }

  private checkFinish(ctx: MinigameContext, sessionId: string, racer: RacerProgress): void {
    const body = ctx.sim.bodies.get(sessionId);
    const player = ctx.state.players.get(sessionId);
    if (!body || !player || body.z > CANDY_CANE_DASH.finishZ) return;
    racer.finishedAt = ctx.elapsed;
    this.finishOrder.push(sessionId);
    if (this.firstFinishAt === null) this.firstFinishAt = ctx.elapsed;
    player.progress = 1;
    player.anim = 'celebrate';
    ctx.sim.freeze(sessionId);
    ctx.emit({ type: 'finish', sessionId, placement: this.finishOrder.length });
  }

  onPlayerLeave(ctx: MinigameContext, sessionId: string): void {
    this.racers.delete(sessionId);
    const index = this.finishOrder.indexOf(sessionId);
    if (index >= 0) this.finishOrder.splice(index, 1);
    ctx.sim.remove(sessionId);
  }

  isFinished(ctx: MinigameContext): boolean {
    const ids = ctx.participantIds().filter((id) => this.racers.has(id));
    if (ids.length === 0) return true;
    if (ids.every((id) => this.racers.get(id)?.finishedAt !== null)) return true;
    if (ctx.elapsed >= CANDY_CANE_DASH.matchCapSeconds) return true;
    return (
      this.firstFinishAt !== null &&
      ctx.elapsed - this.firstFinishAt >= CANDY_CANE_DASH.finishGraceSeconds
    );
  }

  getPlacements(ctx: MinigameContext): string[][] {
    const groups: string[][] = this.finishOrder
      .filter((id) => ctx.state.players.has(id))
      .map((id) => [id]);
    const unfinished = ctx.participantIds()
      .filter((id) => this.racers.has(id) && this.racers.get(id)?.finishedAt === null)
      .sort((a, b) => (this.racers.get(b)?.maxDistance ?? 0) - (this.racers.get(a)?.maxDistance ?? 0));
    for (const id of unfinished) groups.push([id]);
    return groups;
  }

  teardown(ctx: MinigameContext): void {
    ctx.state.entities.clear();
    this.sweeperEntities.clear();
    this.presentEntities.clear();
  }
}
