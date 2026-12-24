export const ROOM_NAME = 'jolly_jammin';

export const MAX_PLAYERS = 4;
export const MIN_PLAYERS = 1;
export const MAX_NAME_LENGTH = 16;
export const MAX_LOBBY_NAME_LENGTH = 28;

/** Server simulation + state patch rate (Hz). */
export const SIM_RATE_HZ = 30;
export const SIM_DT = 1 / SIM_RATE_HZ;

/** Points awarded per final placement in a minigame (index 0 = 1st place). */
export const PLACEMENT_POINTS: readonly number[] = [4, 3, 2, 1];

export const TIMINGS = {
  /** Max time to wait for every client to report assets loaded. */
  loadingTimeoutSeconds: 10,
  countdownSeconds: 3,
  /** Time the "GO!" banner persists before the minigame is considered fully live. */
  roundResultsSeconds: 7,
  tournamentResultsSeconds: 12,
  /** Single-game auto-loop countdown bounds (cannot run faster than 5 seconds). */
  minAutoRetrySeconds: 5,
  defaultAutoRetrySeconds: 5,
  maxAutoRetrySeconds: 60,
  reconnectSeconds: 20,
  /** Pause safeguards. */
  pauseMaxSeconds: 60,
  pauseCooldownSeconds: 20,
  resumeCountdownSeconds: 3,
} as const;

/** Connection health thresholds used for Green / Yellow / Red lobby indicators. */
export const CONNECTION_HEALTH = {
  pingIntervalMs: 3000,
  slowRttMs: 250,
  staleMs: 8000,
} as const;

/**
 * Custom websocket close codes. Colyseus reserves 4000-4003 and 4010 (consented leave, server
 * shutdown, error, failed reconnect, may-try-reconnect), so app codes start at 4500.
 */
export const CLOSE_CODES = {
  KICKED: 4501,
  DISBANDED: 4502,
  /** Colyseus: the client called room.leave() on purpose. */
  CONSENTED: 4000,
  SERVER_SHUTDOWN: 4001,
} as const;
