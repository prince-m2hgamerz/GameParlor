import { z } from "zod";

export const GameSlugSchema = z.enum([
  "tic-tac-toe",
  "ludo",
  "chess",
  "snakes-ladders",
  "checkers",
  "connect-four",
  "reversi",
  "backgammon",
  "battleship",
  "memory-match",
]);

export const AnyGameSlugSchema = z.enum([
  "tic-tac-toe",
  "ludo",
  "chess",
  "snakes-ladders",
  "checkers",
  "connect-four",
  "reversi",
  "backgammon",
  "battleship",
  "memory-match",
  "level-devil",
  "minesweeper",
  "sudoku",
  "2048",
  "snake",
  "brick-breaker",
  "pong-duel",
  "penalty-shootout",
  "dots-and-boxes",
  "gomoku",
  "blackjack-21",
  "solitaire",
  "simon-echo",
  "whack-a-tile",
  "word-guess",
  "quick-math",
  "mancala",
  "go-9x9",
  "mahjong-solitaire",
  "micro-circuit",
  "poker-practice",
  "echo-labyrinth",
  "dont-trust-ui",
  "rage-flappy",
  "troll-quiz",
  "lying-maze",
  "rage-snake",
]);

export const AIDifficultySchema = z.enum([
  "beginner",
  "easy",
  "medium",
  "hard",
  "expert",
]);

export const RoomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{4,8}$/, "Room code must be 4–8 alphanumeric characters");

export const CreateRoomSchema = z.object({
  gameId: GameSlugSchema,
  maxPlayers: z.number().int().min(1).max(4).default(2),
  isPrivate: z.boolean().default(true),
  rated: z.boolean().default(false),
  variantConfig: z.record(z.string(), z.unknown()).default({}),
});

export const JoinRoomSchema = z.object({
  roomCode: RoomCodeSchema,
});

export const RoomActionSchema = z.object({
  sessionId: z.string().min(1).max(120),
  seq: z.number().int().min(0),
  move: z.unknown(),
});

export const ChatMessageSchema = z.object({
  sessionId: z.string().min(1).max(120),
  text: z.string().trim().min(1).max(280),
});

export const ReactionSchema = z.object({
  sessionId: z.string().min(1).max(120),
  code: z.enum(["gg", "wp", "gl", "nice", "thanks", "oops"]),
});

export const QueueJoinSchema = z.object({
  gameId: GameSlugSchema,
  maxPlayers: z.number().int().min(2).max(4).default(2),
  rated: z.boolean().default(false),
});

export const ProfileUpdateSchema = z.object({
  displayName: z.string().trim().min(2).max(32).optional(),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,20}$/, "3–20 lowercase letters, numbers, or underscores")
    .optional(),
  bio: z.string().trim().max(240).optional(),
  favoriteGames: z.array(GameSlugSchema).max(10).optional(),
  privacyProfilePublic: z.boolean().optional(),
  privacyAllowInvites: z.boolean().optional(),
});

export const CreateTournamentSchema = z.object({
  title: z.string().trim().min(3).max(80),
  gameId: GameSlugSchema,
  maxPlayers: z.number().int().min(4).max(32).refine((n) => [4, 8, 16, 32].includes(n), {
    message: "Max players must be 4, 8, 16, or 32",
  }),
  startsAt: z.number().int().positive(),
  rules: z.string().trim().max(400).default("Standard rules apply."),
});

export const FriendActionSchema = z.object({
  action: z.enum(["request", "accept", "reject", "remove", "block", "report"]),
  targetUid: z.string().min(1).max(128).optional(),
  targetUsername: z.string().trim().min(2).max(32).optional(),
  requestId: z.string().min(1).max(128).optional(),
  reason: z.string().trim().max(300).optional(),
});
