export type GameCategory =
  | "board-classic"
  | "strategy-logic"
  | "puzzle-brain"
  | "arcade-action"
  | "adventure-platformer"
  | "troll-ragebait"
  | "racing-sports"
  | "multiplayer-party"
  | "card-casino"
  | "casual-family"
  | "educational-word";

export type GameMode =
  | "ai"
  | "local"
  | "online"
  | "private"
  | "matchmaking"
  | "spectate"
  | "solo";

export type AIDifficulty = "beginner" | "easy" | "medium" | "hard" | "expert";

/** Multiplayer server-authoritative games powered by Socket.IO + pure engines */
export type MultiplayerGameSlug =
  | "tic-tac-toe"
  | "ludo"
  | "chess"
  | "snakes-ladders"
  | "checkers"
  | "connect-four"
  | "reversi"
  | "backgammon"
  | "battleship"
  | "memory-match";

/** Additional instant-play games across arcade, puzzle, platformer, troll/ragebait, sports, party, cards, casual, and word */
export type InstantGameSlug =
  | "level-devil"
  | "minesweeper"
  | "sudoku"
  | "2048"
  | "snake"
  | "brick-breaker"
  | "pong-duel"
  | "penalty-shootout"
  | "dots-and-boxes"
  | "gomoku"
  | "blackjack-21"
  | "solitaire"
  | "simon-echo"
  | "whack-a-tile"
  | "word-guess"
  | "quick-math"
  | "mancala"
  | "go-9x9"
  | "mahjong-solitaire"
  | "micro-circuit"
  | "poker-practice"
  | "echo-labyrinth"
  | "dont-trust-ui"
  | "rage-flappy"
  | "troll-quiz"
  | "lying-maze"
  | "rage-snake";

export type GameSlug = MultiplayerGameSlug | InstantGameSlug;

export interface RuleSection {
  title: string;
  body: string;
  bullets?: string[];
}

export interface CategoryMeta {
  id: GameCategory;
  slug: GameCategory;
  name: string;
  shortName: string;
  tagline: string;
  subcategories: string[];
  accentPalette: [string, string, string];
}

export interface GameMetadata {
  id: GameSlug;
  slug: GameSlug;
  name: string;
  shortName: string;
  category: GameCategory;
  categoryLabel: string;
  subcategory: string;
  tags?: string[];
  engineKind: "board-engine" | "instant";
  tagline: string;
  description: string;
  controlsHint: string;
  playerCounts: number[];
  modes: GameMode[];
  aiDifficulties: AIDifficulty[];
  estimatedMinutes: string;
  durationSortMinutes: number;
  difficultyLabel: "Accessible" | "Intermediate" | "Deep";
  playable: true;
  featured: boolean;
  popular: boolean;
  recentlyAdded: boolean;
  supportsReplay: boolean;
  supportsSpectate: boolean;
  rules: RuleSection[];
  quickSteps: string[];
  accentPalette: [string, string, string];
}

export type UpcomingStatus = "upcoming" | "in_development" | "coming_soon";

export interface UpcomingGameMeta {
  id: string;
  name: string;
  category: GameCategory;
  categoryLabel: string;
  subcategory: string;
  description: string;
  playerCounts: string;
  targetRelease: string;
  status: UpcomingStatus;
  accentPalette: [string, string, string];
  motif: "stones" | "grid" | "tiles" | "track" | "cards" | "maze";
}

export interface PlayerSeat {
  id: string;
  name: string;
  seat: number;
  color: string;
  isAI?: boolean;
  aiDifficulty?: AIDifficulty;
  avatarUrl?: string;
}

export type GamePhase = "setup" | "playing" | "finished";

export interface GameStatus {
  phase: GamePhase;
  winnerIds: string[];
  isDraw: boolean;
  reason?: string;
}

export interface GameEvent {
  type: string;
  message?: string;
  payload?: Record<string, unknown>;
}

export interface MoveValidationResult {
  valid: boolean;
  reason?: string;
}

export interface MoveResult<TState> {
  state: TState;
  events: GameEvent[];
  status: GameStatus;
  notation?: string;
}

export interface RecordedMove<TMove = unknown> {
  seq: number;
  playerId: string;
  move: TMove;
  notation?: string;
  timestamp: number;
}

export interface GameModule<
  TState = unknown,
  TMove = unknown,
  TConfig = Record<string, unknown>
> {
  meta: GameMetadata;
  createInitialState: (
    players: PlayerSeat[],
    config?: TConfig,
    seed?: number
  ) => TState;
  getCurrentPlayerId: (state: TState) => string | null;
  getLegalMoves: (state: TState, playerId: string) => TMove[];
  validateMove: (
    state: TState,
    playerId: string,
    move: TMove
  ) => MoveValidationResult;
  applyMove: (
    state: TState,
    playerId: string,
    move: TMove,
    rng?: () => number
  ) => MoveResult<TState>;
  getStatus: (state: TState) => GameStatus;
  serializePublicState: (state: TState, viewerId: string | null) => unknown;
  getAiMove?: (
    state: TState,
    playerId: string,
    difficulty: AIDifficulty,
    rng?: () => number
  ) => TMove | null;
}

/** Deterministic PRNG (Mulberry32) so tests and replays stay reproducible. */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
