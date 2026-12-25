import { z } from "zod";
import { AnyGameSlugSchema } from "@/lib/validation/schemas";

export const TournamentFormatSchema = z.enum([
  "single_elimination",
  "double_elimination",
  "round_robin",
  "swiss",
  "group_stage_knockout",
  "points_based",
  "time_based_leaderboard",
]);

export const TournamentVisibilitySchema = z.enum(["public", "private"]);
export const TournamentApprovalModeSchema = z.enum(["auto", "host"]);
export const TournamentMatchTypeSchema = z.enum([
  "1v1",
  "multiplayer",
  "team",
  "individual_timed",
  "individual_score",
]);

export const SafeImageUrlSchema = z
  .string()
  .trim()
  .max(600_000)
  .refine(
    (v) =>
      v === "" ||
      (v.length <= 512 &&
        (v.startsWith("https://") ||
          v.startsWith("/api/tournaments/media/") ||
          v.startsWith("/"))) ||
      /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v),
    "Cover image must be an https:// URL or uploaded PNG/JPG/WebP image"
  );

export const TournamentScoringSchema = z.object({
  winPoints: z.number().min(0).max(100).default(3),
  drawPoints: z.number().min(0).max(100).default(1),
  lossPoints: z.number().min(0).max(100).default(0),
  placementPoints: z.array(z.number().min(0).max(100)).min(1).max(8).default([5, 3, 2, 1]),
  metric: z.enum(["time_asc", "score_desc"]).optional(),
  roundsCount: z.number().int().min(1).max(8).optional(),
  groupSize: z.number().int().min(3).max(6).optional(),
  advancePerGroup: z.number().int().min(1).max(3).optional(),
  thirdPlaceMatch: z.boolean().optional(),
  bestOf: z.number().int().min(1).max(5).optional(),
});

export const CreateTournamentV2Schema = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(80),
  description: z.string().trim().max(1000).default(""),
  gameId: AnyGameSlugSchema,
  coverUrl: SafeImageUrlSchema.default(""),
  format: TournamentFormatSchema,
  matchType: TournamentMatchTypeSchema.optional(),
  visibility: TournamentVisibilitySchema.default("public"),
  approvalMode: TournamentApprovalModeSchema.default("auto"),
  minPlayers: z.number().int().min(2).max(64).default(2),
  maxPlayers: z.number().int().min(2).max(64).default(8),
  playersPerMatch: z.number().int().min(1).max(4).optional(),
  registrationOpensAt: z.number().int().positive().optional(),
  registrationClosesAt: z.number().int().positive().optional(),
  startsAt: z.number().int().positive(),
  matchDurationMinutes: z.number().int().min(5).max(10080).default(30),
  checkInMinutes: z.number().int().min(0).max(120).default(15),
  rules: z.string().trim().max(2000).default("Standard fair-play rules apply."),
  prizeDescription: z.string().trim().max(300).default(""),
  publishNow: z.boolean().default(true),
  scoring: TournamentScoringSchema.optional(),
});

export const UpdateTournamentSchema = z.object({
  title: z.string().trim().min(3).max(80).optional(),
  description: z.string().trim().max(1000).optional(),
  coverUrl: SafeImageUrlSchema.optional(),
  visibility: TournamentVisibilitySchema.optional(),
  approvalMode: TournamentApprovalModeSchema.optional(),
  minPlayers: z.number().int().min(2).max(64).optional(),
  maxPlayers: z.number().int().min(2).max(64).optional(),
  registrationOpensAt: z.number().int().positive().optional(),
  registrationClosesAt: z.number().int().positive().optional(),
  startsAt: z.number().int().positive().optional(),
  matchDurationMinutes: z.number().int().min(5).max(10080).optional(),
  checkInMinutes: z.number().int().min(0).max(120).optional(),
  rules: z.string().trim().max(2000).optional(),
  prizeDescription: z.string().trim().max(300).optional(),
});

export const JoinTournamentSchema = z.object({
  inviteCode: z.string().trim().max(24).optional(),
  teamName: z.string().trim().max(32).optional(),
});

export const SubmitResultSchema = z.object({
  winnerIds: z.array(z.string().min(1).max(128)).max(4).default([]),
  scores: z.record(z.string(), z.number().min(-100000).max(10000000)).default({}),
  isDraw: z.boolean().default(false),
  notes: z.string().trim().max(400).optional(),
  evidenceUrl: SafeImageUrlSchema.optional(),
});

export const SubmitLeaderboardRunSchema = z.object({
  metricValue: z.number().min(0).max(100000000),
  tiebreakerValue: z.number().min(0).max(100000).optional(),
  evidenceUrl: SafeImageUrlSchema.optional(),
  notes: z.string().trim().max(300).optional(),
});

export const OpenDisputeSchema = z.object({
  matchId: z.string().min(1).max(128),
  reason: z.string().trim().min(5, "Please explain the dispute").max(600),
  evidenceText: z.string().trim().max(800).optional(),
  evidenceUrl: SafeImageUrlSchema.optional(),
});

export const DisputeEvidenceSchema = z.object({
  text: z.string().trim().min(2).max(800),
  evidenceUrl: SafeImageUrlSchema.optional(),
});

export const ResolveDisputeSchema = z.object({
  action: z.enum(["host_decide", "mutual_agree"]),
  resolutionReason: z.string().trim().min(5, "Provide a clear reason for the decision").max(600),
  winnerIds: z.array(z.string().min(1).max(128)).max(4).default([]),
  isDraw: z.boolean().default(false),
  scores: z.record(z.string(), z.number()).default({}),
});

export const AnnouncementSchema = z.object({
  title: z.string().trim().min(2).max(100),
  message: z.string().trim().min(2).max(1200),
  pinned: z.boolean().default(false),
});

export const HostFeedbackSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(500).default(""),
});

export const ReportHostSchema = z.object({
  reason: z.string().trim().min(10, "Please describe the issue (min 10 chars)").max(600),
  category: z.enum(["harassment", "cheating", "spam", "other"]).default("other"),
});

export const HostParticipantActionSchema = z.object({
  uid: z.string().min(1).max(128),
  action: z.enum(["approve", "reject", "kick", "disqualify", "move_seed"]),
  seed: z.number().int().min(1).max(128).optional(),
  reason: z.string().trim().max(300).optional(),
});

export const MatchHostActionSchema = z.object({
  action: z.enum(["forfeit_player", "rematch", "set_deadline", "set_schedule"]),
  targetUid: z.string().min(1).max(128).optional(),
  deadlineAt: z.number().int().positive().optional(),
  scheduledAt: z.number().int().positive().optional(),
  reason: z.string().trim().max(400).optional(),
});

export const CreateInviteSchema = z.object({
  maxUses: z.number().int().min(1).max(200).optional(),
  expiresInHours: z.number().int().min(1).max(720).optional(),
});
