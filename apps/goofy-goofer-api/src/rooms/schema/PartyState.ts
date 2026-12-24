import { ArraySchema, MapSchema, Schema, type } from '@colyseus/schema';
import {
  MINIGAME_IDS,
  TIMINGS,
  type ConnectionHealth,
  type PartyPhase,
  type PlayerAnimState,
} from '@average.dev/goofy-goofer-shared';

/** Sleigh Race per-player state (remaining times are seconds left so clients need no shared clock). */
export class RacerState extends Schema {
  @type('uint8') lap = 0;
  @type('uint8') place = 0;
  /** '' | ItemId | 'rolling' */
  @type('string') item = '';
  @type('uint8') itemCharges = 0;
  @type('float32') speed = 0;
  @type('int8') driftDir = 0;
  @type('float32') driftCharge = 0;
  @type('float32') boostLeft = 0;
  @type('float32') boostPower = 0;
  @type('float32') spinLeft = 0;
  @type('float32') invincibleLeft = 0;
  @type('float32') shieldLeft = 0;
  @type('float32') bellLeft = 0;
  @type('float32') finishTime = 0;
  @type('float32') steer = 0;
  @type('float32') kickX = 0;
  @type('float32') kickZ = 0;
}

/** Feast Square per-player state (remaining times are seconds left). */
export class FeastPlayerState extends Schema {
  @type('uint16') score = 0;
  @type('uint8') tier = 1;
  @type('float32') dashLeft = 0;
  @type('float32') dashCooldownLeft = 0;
  @type('float32') buffLeft = 0;
}

export class PlayerState extends Schema {
  @type('string') sessionId = '';
  @type('string') name = '';
  /** '' = not selected yet. */
  @type('string') characterId = '';
  @type('boolean') isReady = false;
  @type('boolean') isLeader = false;
  @type('boolean') connected = true;
  @type('string') connectionHealth: ConnectionHealth = 'healthy';
  @type('boolean') assetsLoaded = false;
  @type('float32') x = 0;
  @type('float32') y = 0;
  @type('float32') z = 0;
  @type('float32') rotY = 0;
  @type('float32') vx = 0;
  @type('float32') vz = 0;
  @type('string') anim: PlayerAnimState = 'idle';
  /** false = eliminated / finished / not part of the current round. */
  @type('boolean') active = false;
  /** Last input sequence number the server applied (for client reconciliation). */
  @type('uint32') lastInputSeq = 0;
  /** Race progress 0..1 (minigame-specific; used by HUDs). */
  @type('float32') progress = 0;
  @type('uint8') joinOrder = 0;
  /** Sleigh Race only. */
  @type(RacerState) racer = new RacerState();
  /** Feast Square only. */
  @type(FeastPlayerState) feast = new FeastPlayerState();
}

export class EntityState extends Schema {
  @type('string') id = '';
  /** Minigame-specific kind, e.g. 'tile', 'sweeper', 'present'. */
  @type('string') kind = '';
  @type('float32') x = 0;
  @type('float32') y = 0;
  @type('float32') z = 0;
  @type('float32') rotY = 0;
  @type('string') state = '';
  @type('float32') stateTimer = 0;
}

export class PauseState extends Schema {
  @type('boolean') paused = false;
  @type('string') pausedBySessionId = '';
  @type('string') pausedByName = '';
  @type('float32') secondsRemaining = 0;
  /** > 0 while the post-pause 3-2-1 is running. */
  @type('float32') resumeCountdown = 0;
}

export class PartyState extends Schema {
  @type('string') lobbyName = '';
  @type('string') phase: PartyPhase = 'lobby';
  /** 'tournament' | 'single' */
  @type('string') modeKind = 'tournament';
  @type('string') singleMinigameId = '';
  /** Selected minigames for custom tournament mode (synced to every client). */
  @type(['string']) tournamentMinigameIds = new ArraySchema<string>(...MINIGAME_IDS);
  /** Extensible per-minigame lobby settings keyed by "<minigameId>:<settingKey>". */
  @type({ map: 'string' }) gameSettings = new MapSchema<string>();
  /** Single-game auto-loop toggle and countdown delay (strictly >= 5s). */
  @type('boolean') autoRetryEnabled = false;
  @type('uint8') autoRetryDelaySeconds: number = TIMINGS.defaultAutoRetrySeconds;
  @type('string') currentMinigameId = '';
  @type('uint8') roundIndex = 0;
  @type('uint8') roundCount = 0;
  /** Seconds left in the current phase (countdown, results) or round time remaining. */
  @type('float32') phaseTimer = 0;
  /** Elapsed round time in seconds (frozen while paused). */
  @type('float32') roundElapsed = 0;
  @type('float32') roundSeed = 0;
  @type(PauseState) pause = new PauseState();
  @type({ map: PlayerState }) players = new MapSchema<PlayerState>();
  @type({ map: EntityState }) entities = new MapSchema<EntityState>();
  /** Tournament totals keyed by sessionId. */
  @type({ map: 'uint16' }) scores = new MapSchema<number>();
  /** Last round placements, each entry "sessionId:placement:points". */
  @type(['string']) lastPlacements = new ArraySchema<string>();
}
