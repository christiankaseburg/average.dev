import type { CharacterId } from './characters';
import type { MinigameId } from './minigames';

export type PartyPhase =
  | 'lobby'
  | 'loading'
  | 'countdown'
  | 'playing'
  | 'round_results'
  | 'tournament_results';

/** Player network quality indicator shown in the lobby (green / yellow / red). */
export type ConnectionHealth = 'healthy' | 'slow' | 'reconnecting';

/** What the server says a player is doing. The client maps this to animation clips. */
export type PlayerAnimState =
  | 'idle'
  | 'run'
  | 'jump'
  | 'fall'
  | 'push'
  | 'knocked'
  | 'getup'
  | 'celebrate'
  | 'sad'
  | 'eliminated';

/** Discrete things that happened. The client maps these to effects and sounds. */
export type GameEvent =
  | { type: 'push_hit'; attackerId: string; targetId: string }
  | { type: 'push_miss'; attackerId: string }
  | { type: 'knockdown'; sessionId: string; source: string }
  | { type: 'eliminated'; sessionId: string; placement: number }
  | { type: 'respawn'; sessionId: string }
  | { type: 'tile_shake'; entityId: string }
  | { type: 'tile_fall'; entityId: string }
  | { type: 'checkpoint'; sessionId: string; index: number }
  | { type: 'finish'; sessionId: string; placement: number }
  | { type: 'countdown'; value: number }
  | { type: 'go' }
  | { type: 'round_end'; minigameId: MinigameId }
  | SleighGameEvent
  | FeastGameEvent;

export interface LobbyMetadata {
  lobbyName: string;
  leaderName: string;
  phase: PartyPhase;
  playerCount: number;
  maxPlayers: number;
  createdAt: number;
}

export interface LobbySummary extends LobbyMetadata {
  roomId: string;
}

export interface HealthResponse {
  status: 'ok';
  server: 'goofy-goofer-api';
  uptimeSeconds: number;
  timestamp: string;
}

export interface CreatePartyOptions {
  playerName: string;
  lobbyName?: string;
}

export interface JoinPartyOptions {
  playerName: string;
}

export interface PlacementEntry {
  sessionId: string;
  placement: number;
  points: number;
}

export interface PauseSnapshot {
  paused: boolean;
  pausedBySessionId: string;
  pausedByName: string;
}

export interface PlayerSummary {
  sessionId: string;
  name: string;
  characterId: CharacterId | '';
}

export type ItemId =
  | 'candy_turbo'
  | 'present_trap'
  | 'snowball'
  | 'triple_turbo'
  | 'frosty_shield'
  | 'golden_bell';

/** Sleigh Race per-player state as synced by the server (remaining times are seconds left). */
export interface RacerSnapshot {
  lap: number;
  place: number;
  /** '' | ItemId | 'rolling' */
  item: string;
  itemCharges: number;
  speed: number;
  driftDir: number;
  driftCharge: number;
  boostLeft: number;
  boostPower: number;
  spinLeft: number;
  invincibleLeft: number;
  shieldLeft: number;
  bellLeft: number;
  finishTime: number;
  /** Eased steering + bump kick, synced so client prediction replays exactly like the server. */
  steer: number;
  kickX: number;
  kickZ: number;
}

export type SleighBoostKind = 'turbo' | 'drift' | 'pad' | 'bell';

export type SleighGameEvent =
  | { type: 'item_pickup'; sessionId: string; entityId: string }
  | { type: 'item_ready'; sessionId: string; item: ItemId }
  | { type: 'item_use'; sessionId: string; item: ItemId }
  | { type: 'boost'; sessionId: string; kind: SleighBoostKind }
  | { type: 'spinout'; sessionId: string; source: 'trap' | 'snowball' | 'bell' }
  | { type: 'shield_block'; sessionId: string }
  | { type: 'bump'; sessionId: string; otherId: string; strength: number }
  | { type: 'lap'; sessionId: string; lap: number; final: boolean };

export type FeastTier = 1 | 2 | 3 | 4;

export type FeastItemKind =
  | 'peppermint'
  | 'ginger_cookie'
  | 'marshmallow'
  | 'cocoa_mug'
  | 'candy_cane'
  | 'present_stack'
  | 'snow_pile'
  | 'lamp_post'
  | 'bumper_snowman'
  | 'christmas_tree'
  | 'gingerbread_house'
  | 'golden_star';

/** Feast Square per-player state as synced by the server. */
export interface FeastPlayerSnapshot {
  score: number;
  tier: number;
  dashLeft: number;
  dashCooldownLeft: number;
  buffLeft: number;
}

export type FeastGameEvent =
  | {
      type: 'feast_eat_item';
      sessionId: string;
      entityId: string;
      kind: FeastItemKind;
      tier: FeastTier;
      points: number;
      eaterX: number;
      eaterZ: number;
    }
  | { type: 'feast_eat_player'; eaterId: string; victimId: string; points: number }
  | { type: 'feast_tier_up'; sessionId: string; tier: FeastTier }
  | { type: 'feast_dash'; sessionId: string }
  | { type: 'feast_star_buff'; sessionId: string }
  | { type: 'feast_drop'; count: number };
