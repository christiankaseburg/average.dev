import {
  CANDY_CANE_DASH,
  CANDY_CHECKPOINTS,
  CANDY_SWEEPERS,
  CANDY_PRESENTS,
  FROSTY_TILES,
  allCandyHazards,
  candyStartSpawns,
  checkpointIndexFor,
  createBody,
  createCandyColliders,
  createFrostyColliders,
  deriveAnim,
  frostySpawnPoints,
  frostyTileCenter,
  frostyTileId,
  hazardHitsBody,
  hazardPushOrigin,
  knockDown,
  presentX,
  resolvePush,
  stepPlayer,
  sweeperAngle,
  teleportBody,
  SIM_DT,
  type Collider,
  type GameEvent,
  type MinigameId,
  type PlayerBody,
  type PlayerInputPayload,
  type CharacterId,
} from '@average.dev/christmas-party-shared';

/**
 * DEV ONLY: a tiny in-browser stand-in for the Colyseus server, used by `harness.html` to
 * exercise the whole game client (prediction, interpolation, effects, sounds, camera, scenes)
 * without the API running. It follows the same contract as the real server.
 */
interface Participant {
  id: string;
  name: string;
  characterId: CharacterId;
  body: PlayerBody;
  active: boolean;
  anim: string;
  lastInputSeq: number;
  checkpoint: number;
  respawnAt: number;
  progress: number;
}

interface MockEntity {
  id: string;
  kind: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  state: string;
  stateTimer: number;
}

type EventHandler = (event: GameEvent) => void;

const NAMES: readonly [string, CharacterId][] = [
  ['You', 'santa'],
  ['Ginger', 'gingerbread'],
  ['Frosty', 'snowman'],
  ['Grumpy', 'grumpy'],
];

export class MockServer {
  readonly selfId = 'self';
  phase: 'loading' | 'countdown' | 'playing' = 'loading';
  phaseTimer = 0;
  private elapsed = 0;
  private now = 0;
  private input: PlayerInputPayload = { seq: 0, moveX: 0, moveZ: 0, jump: false, push: false };
  private readonly colliders: Collider[];
  private readonly participants: Participant[] = [];
  private readonly entities = new Map<string, MockEntity>();
  private readonly handlers = new Set<EventHandler>();
  private nextTileDrop = 3;
  private seed = 7;

  constructor(readonly minigameId: MinigameId) {
    this.colliders = minigameId === 'frosty_tiles' ? createFrostyColliders() : createCandyColliders();
    const spawns = minigameId === 'frosty_tiles' ? frostySpawnPoints() : candyStartSpawns();
    NAMES.forEach(([name, characterId], i) => {
      const spawn = spawns[i % spawns.length];
      this.participants.push({
        id: i === 0 ? this.selfId : `bot${i}`,
        name,
        characterId,
        body: createBody(spawn.x, spawn.y, spawn.z, spawn.faceY),
        active: true,
        anim: 'idle',
        lastInputSeq: 0,
        checkpoint: 0,
        respawnAt: 0,
        progress: 0,
      });
    });
    this.buildEntities();
  }

  onEvent(handler: EventHandler): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  private emit(event: GameEvent): void {
    this.handlers.forEach((h) => h(event));
  }

  private random(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  private buildEntities(): void {
    if (this.minigameId === 'frosty_tiles') {
      for (let row = 0; row < FROSTY_TILES.gridSize; row += 1) {
        for (let col = 0; col < FROSTY_TILES.gridSize; col += 1) {
          const { x, z } = frostyTileCenter(row, col);
          const id = frostyTileId(row, col);
          this.entities.set(id, { id, kind: 'tile', x, y: 0, z, rotY: 0, state: 'idle', stateTimer: 0 });
        }
      }
      return;
    }
    for (const s of CANDY_SWEEPERS) {
      this.entities.set(s.id, { id: s.id, kind: 'sweeper', x: s.x, y: 0, z: s.z, rotY: s.phase, state: '', stateTimer: 0 });
    }
    for (const p of CANDY_PRESENTS) {
      this.entities.set(p.id, { id: p.id, kind: 'present', x: p.baseX, y: 0, z: p.z, rotY: 0, state: '', stateTimer: 0 });
    }
  }

  assetsLoaded(): void {
    if (this.phase === 'loading') {
      this.phase = 'countdown';
      this.phaseTimer = 3;
    }
  }

  setInput(input: PlayerInputPayload): void {
    this.input = input;
  }

  tick(dt: number): void {
    if (this.phase === 'countdown') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.phase = 'playing';
        this.emit({ type: 'go' });
      }
      return;
    }
    if (this.phase !== 'playing') return;
    this.elapsed += dt;
    this.now += dt;
    if (this.minigameId === 'frosty_tiles') this.stepTiles(dt);
    this.participants.forEach((p, index) => this.stepParticipant(p, index));
    if (this.minigameId === 'candy_cane_dash') this.stepCandy();
  }

  private stepTiles(dt: number): void {
    this.nextTileDrop -= dt;
    this.entities.forEach((e) => {
      e.stateTimer += dt;
      if (e.state === 'shaking' && e.stateTimer >= FROSTY_TILES.shakeSeconds) {
        e.state = 'falling';
        e.stateTimer = 0;
        this.emit({ type: 'tile_fall', entityId: e.id });
      } else if (e.state === 'falling' && e.stateTimer >= FROSTY_TILES.fallSeconds) {
        e.state = 'gone';
        e.stateTimer = 0;
      }
      const collider = this.colliders.find((c) => c.id === e.id);
      if (collider) collider.active = e.state === 'idle' || e.state === 'shaking';
    });
    if (this.nextTileDrop <= 0) {
      const idle = [...this.entities.values()].filter((e) => e.state === 'idle');
      if (idle.length > 1) {
        const tile = idle[Math.floor(this.random() * idle.length)];
        tile.state = 'shaking';
        tile.stateTimer = 0;
        this.emit({ type: 'tile_shake', entityId: tile.id });
      }
      this.nextTileDrop = Math.max(0.9, 2.2 - this.elapsed * 0.02);
    }
  }

  private botInput(index: number): { moveX: number; moveZ: number; jump: boolean } {
    const t = this.elapsed + index * 1.7;
    if (this.minigameId === 'frosty_tiles') {
      return { moveX: Math.sin(t * 0.7) * 0.8, moveZ: Math.cos(t * 0.9) * 0.8, jump: Math.sin(t * 2.3) > 0.97 };
    }
    return { moveX: Math.sin(t * 0.6) * 0.7, moveZ: -0.65, jump: Math.sin(t * 3.1) > 0.96 };
  }

  private stepParticipant(p: Participant, index: number): void {
    const isSelf = p.id === this.selfId;
    if (!p.active) return;
    if (this.now < p.respawnAt) return;
    const input = isSelf ? this.input : this.botInput(index);
    stepPlayer(p.body, input, this.colliders, SIM_DT, this.now);
    if (isSelf) {
      p.lastInputSeq = this.input.seq;
      if (this.input.push) {
        const targets = this.participants.filter((o) => o.active).map((o) => ({ id: o.id, body: o.body }));
        const result = resolvePush({ id: p.id, body: p.body }, targets, this.now, false);
        if (result.performed && result.hits.length === 0) this.emit({ type: 'push_miss', attackerId: p.id });
        result.hits.forEach((target) => this.emit({ type: 'push_hit', attackerId: p.id, targetId: target }));
      }
    }
    p.anim = deriveAnim(p.body, this.now);
    p.progress = this.minigameId === 'candy_cane_dash' ? Math.min(1, Math.max(0, -p.body.z / 104)) : 0;
    if (this.minigameId === 'frosty_tiles' && p.body.y < FROSTY_TILES.killY) {
      p.active = false;
      p.anim = 'eliminated';
      this.emit({ type: 'eliminated', sessionId: p.id, placement: 2 });
    }
  }

  private stepCandy(): void {
    const hazards = allCandyHazards(this.now);
    this.participants.forEach((p) => {
      if (!p.active || this.now < p.respawnAt) return;
      const wasKnocked = this.now < p.body.knockedUntil;
      if (!wasKnocked) {
        for (const h of hazards) {
          if (!hazardHitsBody(h, p.body)) continue;
          const origin = hazardPushOrigin(h, p.body);
          knockDown(p.body, this.now, origin.x, origin.z);
          this.emit({ type: 'knockdown', sessionId: p.id, source: h.id });
          break;
        }
      }
      const cp = checkpointIndexFor(p.body.z);
      if (cp > p.checkpoint) {
        p.checkpoint = cp;
        this.emit({ type: 'checkpoint', sessionId: p.id, index: cp });
      }
      if (p.body.y < CANDY_CANE_DASH.killY) {
        const spawn = CANDY_CHECKPOINTS[p.checkpoint];
        teleportBody(p.body, spawn.spawnX, 0, spawn.spawnZ, Math.PI);
        this.emit({ type: 'respawn', sessionId: p.id });
      }
    });
    this.entities.forEach((e) => {
      const sweeper = CANDY_SWEEPERS.find((s) => s.id === e.id);
      if (sweeper) e.rotY = sweeperAngle(sweeper, this.now);
      const present = CANDY_PRESENTS.find((s) => s.id === e.id);
      if (present) e.x = presentX(present, this.now);
    });
  }

  /** Builds the room-state shape `PartyStore` reads (Map-like `forEach` collections). */
  buildState(roundIndex: number): Record<string, unknown> {
    const players = new Map<string, Record<string, unknown>>();
    this.participants.forEach((p, i) => {
      players.set(p.id, {
        sessionId: p.id,
        name: p.name,
        characterId: p.characterId,
        isReady: true,
        isLeader: i === 0,
        connected: true,
        assetsLoaded: true,
        active: p.active,
        joinOrder: i,
        progress: p.progress,
        x: p.body.x,
        y: p.body.y,
        z: p.body.z,
        rotY: p.body.faceY,
        vx: p.body.vx,
        vz: p.body.vz,
        anim: p.anim,
        lastInputSeq: p.lastInputSeq,
      });
    });
    return {
      lobbyName: 'Harness',
      phase: this.phase,
      modeKind: 'single',
      singleMinigameId: this.minigameId,
      currentMinigameId: this.minigameId,
      roundIndex,
      roundCount: 1,
      phaseTimer: Math.max(0, this.phaseTimer),
      roundElapsed: this.elapsed,
      pause: { paused: false, pausedBySessionId: '', pausedByName: '', secondsRemaining: 0, resumeCountdown: 0 },
      players,
      entities: new Map(this.entities),
      scores: new Map<string, number>(),
      lastPlacements: [],
    };
  }
}
