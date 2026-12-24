import {
  FROSTY_DROP_PRESETS,
  FROSTY_TILES,
  createFrostyColliders,
  frostyDropInterval,
  frostySpawnPoints,
  frostyTileCenter,
  frostyTileId,
  getFrostyDropPreset,
  type BoxCollider,
  type FrostyDropPreset,
  type FrostyTileState,
  type MinigameId,
} from '@average.dev/goofy-goofer-shared';
import type { EntityState } from '../../rooms/schema/PartyState';
import { addEntity } from '../common/entities';
import type { Minigame, MinigameContext } from '../Minigame';

interface TileRuntime {
  entity: EntityState;
  collider: BoxCollider;
}

/**
 * Frosty Tiles: a grid of floating ice tiles. Random tiles shake, then fall. Players who fall into
 * the cocoa are out; the last tile is never dropped so the winner is decided by pushing.
 */
export class FrostyTilesMinigame implements Minigame {
  readonly id: MinigameId = 'frosty_tiles';

  private readonly tiles = new Map<string, TileRuntime>();
  /** Elimination groups in the order they happened (earliest first). */
  private readonly eliminations: string[][] = [];
  private initialPlayers = 0;
  private dropPreset: FrostyDropPreset = FROSTY_DROP_PRESETS.normal;
  private nextDropAt: number = FROSTY_DROP_PRESETS.normal.firstDropDelaySeconds;
  private lastTileSince: number | null = null;
  private timedOut = false;

  setup(ctx: MinigameContext): void {
    this.tiles.clear();
    this.eliminations.length = 0;
    this.dropPreset = getFrostyDropPreset(ctx.getSetting('dropSpeed'));
    this.nextDropAt = this.dropPreset.firstDropDelaySeconds;
    this.lastTileSince = null;
    this.timedOut = false;

    const colliders = createFrostyColliders();
    ctx.sim.reset(colliders);
    ctx.state.entities.clear();

    for (let row = 0; row < FROSTY_TILES.gridSize; row += 1) {
      for (let col = 0; col < FROSTY_TILES.gridSize; col += 1) {
        const id = frostyTileId(row, col);
        const { x, z } = frostyTileCenter(row, col);
        const entity = addEntity(ctx.state.entities, { id, kind: 'tile', x, y: 0, z, state: 'idle' });
        const collider = colliders.find((c) => c.id === id) as BoxCollider;
        this.tiles.set(id, { entity, collider });
      }
    }

    const spawns = frostySpawnPoints();
    const ids = ctx.participantIds();
    this.initialPlayers = ids.length;
    ids.forEach((sessionId, index) => {
      const player = ctx.state.players.get(sessionId);
      if (!player) return;
      ctx.sim.spawn(sessionId, spawns[index % spawns.length]);
      player.active = true;
      player.progress = 0;
    });
    ctx.sim.syncState();
  }

  step(ctx: MinigameContext, dt: number): void {
    this.updateTiles(ctx, dt);
    this.maybeDropTile(ctx);
    this.checkEliminations(ctx);
    this.trackLastTile(ctx);
    if (ctx.elapsed >= FROSTY_TILES.matchCapSeconds) this.timedOut = true;
  }

  private tileStateOf(tile: TileRuntime): FrostyTileState {
    return tile.entity.state as FrostyTileState;
  }

  /** Tiles that are safe from future drops (shaking tiles are already doomed). */
  private remainingTiles(): number {
    let count = 0;
    for (const tile of this.tiles.values()) {
      if (this.tileStateOf(tile) === 'idle') count += 1;
    }
    return count;
  }

  private updateTiles(ctx: MinigameContext, dt: number): void {
    for (const tile of this.tiles.values()) {
      const state = this.tileStateOf(tile);
      if (state === 'shaking') {
        tile.entity.stateTimer += dt;
        if (tile.entity.stateTimer >= this.dropPreset.shakeSeconds) {
          tile.entity.state = 'falling';
          tile.entity.stateTimer = 0;
          tile.collider.active = false;
          ctx.emit({ type: 'tile_fall', entityId: tile.entity.id });
        }
      } else if (state === 'falling') {
        tile.entity.stateTimer += dt;
        if (tile.entity.stateTimer >= FROSTY_TILES.fallSeconds) {
          tile.entity.state = 'gone';
          tile.entity.stateTimer = 0;
        }
      }
    }
  }

  private maybeDropTile(ctx: MinigameContext): void {
    if (ctx.elapsed < this.nextDropAt) return;
    const idle: TileRuntime[] = [];
    for (const tile of this.tiles.values()) {
      if (this.tileStateOf(tile) === 'idle') idle.push(tile);
    }
    // Never drop the final tile: the winner is decided by pushing.
    if (idle.length === 0 || this.remainingTiles() <= 1) return;
    const pick = idle[Math.floor(ctx.rng() * idle.length)];
    pick.entity.state = 'shaking';
    pick.entity.stateTimer = 0;
    ctx.emit({ type: 'tile_shake', entityId: pick.entity.id });
    this.nextDropAt = ctx.elapsed + frostyDropInterval(ctx.elapsed, this.dropPreset);
  }

  private activeIds(ctx: MinigameContext): string[] {
    return ctx.participantIds().filter((id) => ctx.state.players.get(id)?.active);
  }

  private checkEliminations(ctx: MinigameContext): void {
    const active = this.activeIds(ctx);
    const fallen = active.filter((id) => {
      const body = ctx.sim.bodies.get(id);
      return body !== undefined && body.y < FROSTY_TILES.killY;
    });
    if (fallen.length === 0) return;
    const placement = active.length - fallen.length + 1;
    for (const id of fallen) this.eliminate(ctx, id, placement);
    this.eliminations.push(fallen);
  }

  private eliminate(ctx: MinigameContext, sessionId: string, placement: number): void {
    const player = ctx.state.players.get(sessionId);
    if (!player) return;
    player.active = false;
    player.anim = 'eliminated';
    ctx.emit({ type: 'eliminated', sessionId, placement });
  }

  private trackLastTile(ctx: MinigameContext): void {
    if (this.remainingTiles() <= 1) {
      if (this.lastTileSince === null) this.lastTileSince = ctx.elapsed;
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
    if (this.timedOut) return true;
    const active = this.activeIds(ctx).length;
    if (this.initialPlayers <= 1) {
      if (active === 0) return true;
      const sinceLast = this.lastTileSince === null ? 0 : ctx.elapsed - this.lastTileSince;
      return this.lastTileSince !== null && sinceLast >= FROSTY_TILES.soloLastTileSeconds;
    }
    return active <= 1;
  }

  getPlacements(ctx: MinigameContext): string[][] {
    const groups: string[][] = [];
    const survivors = this.activeIds(ctx);
    if (survivors.length > 0) groups.push(survivors);
    for (let i = this.eliminations.length - 1; i >= 0; i -= 1) {
      const group = this.eliminations[i].filter((id) => ctx.state.players.has(id));
      if (group.length > 0) groups.push(group);
    }
    return groups;
  }

  teardown(ctx: MinigameContext): void {
    ctx.state.entities.clear();
    this.tiles.clear();
  }
}
