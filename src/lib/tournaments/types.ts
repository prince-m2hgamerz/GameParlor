import type { GameSlug } from "@/games/types";

export type TournamentFormat =
  | "single_elimination"
  | "double_elimination"
  | "round_robin"
  | "swiss"
  | "group_stage_knockout"
  | "points_based"
  | "time_based_leaderboard";

export type TournamentStatus =
  | "draft"
  | "open"
  | "paused"
  | "check_in"
  | "live"
  | "completed"
  | "cancelled";

export type TournamentVisibility = "public" | "private";
export type TournamentApprovalMode = "auto" | "host";
export type TournamentMatchType = "1v1" | "multiplayer" | "team" | "individual_timed" | "individual_score";

export type MatchStatus =
  | "pending"
  | "scheduled"
  | "check_in"
  | "live"
  | "awaiting_confirmation"
  | "disputed"
  | "completed"
  | "bye"
  | "forfeit";

export type VerificationSource =
  | "none"
  | "engine"
  | "mutual_agreement"
  | "host_ruling"
  | "bye"
  | "timeout";

export type ParticipantStatus = "pending" | "approved" | "rejected" | "withdrawn" | "disqualified" | "eliminated";

export interface TournamentScoringConfig {
  winPoints: number;
  drawPoints: number;
  lossPoints: number;
  placementPoints: number[]; // e.g., [5, 3, 2, 1] for 4-player heats
  metric?: "time_asc" | "score_desc"; // for leaderboard formats
  roundsCount?: number; // for swiss or points_based
  groupSize?: number; // for group_stage_knockout
  advancePerGroup?: number; // for group_stage_knockout
  thirdPlaceMatch?: boolean;
  bestOf?: number;
}

export interface TournamentRecord {
  id: string;
  title: string;
  description: string;
  gameId: GameSlug;
  coverUrl: string;
  format: TournamentFormat;
  matchType: TournamentMatchType;
  status: TournamentStatus;
  visibility: TournamentVisibility;
  approvalMode: TournamentApprovalMode;
  hostUid: string;
  hostName: string;
  minPlayers: number;
  maxPlayers: number;
  playersPerMatch: number;
  participantsCount: number;
  approvedCount: number;
  participantUids: string[];
  registrationOpensAt: number;
  registrationClosesAt: number;
  startsAt: number;
  matchDurationMinutes: number;
  checkInMinutes: number;
  rules: string;
  rulesLocked: boolean;
  prizeDescription: string;
  entryType: "free";
  inviteCode: string | null;
  scoring: TournamentScoringConfig;
  currentRound: number;
  totalRounds: number;
  championUid?: string | null;
  championName?: string | null;
  runnerUpUid?: string | null;
  runnerUpName?: string | null;
  cancellationReason?: string | null;
  revision: number;
  featured: boolean;
  createdAt: number;
  updatedAt: number;
  startedAt?: number | null;
  completedAt?: number | null;
}

export interface TournamentParticipantRecord {
  id: string; // `${tournamentId}_${uid}`
  tournamentId: string;
  uid: string;
  displayName: string;
  username?: string;
  teamName?: string | null;
  status: ParticipantStatus;
  seed: number;
  checkedIn: boolean;
  checkedInAt?: number | null;
  groupId?: string | null;
  lossesCount: number;
  bestMetric?: number | null; // ms for time_asc, score for score_desc
  bestTiebreaker?: number | null; // e.g., deaths count for Level Bihar
  submissionEvidenceUrl?: string | null;
  joinedAt: number;
  updatedAt: number;
}

export interface TournamentRoundRecord {
  id: string; // `${tournamentId}_${stage}_${roundNumber}`
  tournamentId: string;
  roundNumber: number;
  stage: "winners" | "losers" | "grand_finals" | "round_robin" | "swiss" | "group" | "knockout" | "heat" | "leaderboard";
  label: string;
  status: "upcoming" | "live" | "completed";
  groupId?: string | null;
  matchIds: string[];
  startsAt?: number | null;
  deadlineAt?: number | null;
}

export interface MatchSubmission {
  submittedByUid: string;
  winnerIds: string[];
  scores: Record<string, number>;
  isDraw: boolean;
  notes?: string;
  evidenceUrl?: string | null;
  submittedAt: number;
  confirmedByUids: string[];
}

export interface TournamentMatchRecord {
  id: string;
  tournamentId: string;
  gameId: GameSlug;
  roundNumber: number;
  matchOrder: number;
  stage: TournamentRoundRecord["stage"];
  groupId?: string | null;
  label: string;
  playerIds: string[];
  playerNames: Record<string, string>;
  checkedInUids: string[];
  status: MatchStatus;
  roomCode?: string | null;
  sessionId?: string | null;
  scheduledAt?: number | null;
  deadlineAt?: number | null;
  winnerIds: string[];
  isDraw: boolean;
  scores: Record<string, number>;
  verificationSource: VerificationSource;
  verifiedAt?: number | null;
  pendingSubmission?: MatchSubmission | null;
  nextMatchId?: string | null;
  nextSlot?: number | null;
  loserNextMatchId?: string | null;
  loserNextSlot?: number | null;
  disputeId?: string | null;
  endReason?: string | null;
  updatedAt: number;
  createdAt: number;
}

export interface DisputeEvidenceItem {
  uid: string;
  name: string;
  text: string;
  evidenceUrl?: string | null;
  createdAt: number;
}

export interface TournamentDisputeRecord {
  id: string;
  tournamentId: string;
  matchId: string;
  hostUid: string;
  matchPlayerIds: string[];
  involvesHost: boolean;
  openedByUid: string;
  openedByName: string;
  reason: string;
  status: "open" | "resolved" | "mutual_resolved" | "cancelled";
  evidence: DisputeEvidenceItem[];
  resolutionReason?: string | null;
  resolvedByUid?: string | null;
  resolvedWinnerIds?: string[];
  resolvedIsDraw?: boolean;
  createdAt: number;
  resolvedAt?: number | null;
}

export interface TournamentInvitationRecord {
  id: string;
  tournamentId: string;
  code: string;
  createdByUid: string;
  expiresAt?: number | null;
  maxUses?: number | null;
  usesCount: number;
  active: boolean;
  createdAt: number;
}

export interface TournamentStandingRecord {
  id: string; // `${tournamentId}_${uid}`
  tournamentId: string;
  uid: string;
  displayName: string;
  groupId?: string | null;
  rank: number;
  played: number;
  wins: number;
  losses: number;
  draws: number;
  points: number;
  scoreFor: number;
  scoreAgainst: number;
  tiebreaker: number; // Buchholz or time/score metric
  bestMetric?: number | null;
  eliminated: boolean;
  updatedAt: number;
}

export interface TournamentAnnouncementRecord {
  id: string;
  tournamentId: string;
  authorUid: string;
  authorName: string;
  title: string;
  message: string;
  pinned: boolean;
  createdAt: number;
}

export interface TournamentAuditLogRecord {
  id: string;
  tournamentId: string;
  actorUid: string;
  actorName: string;
  action: string;
  summary: string;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
  createdAt: number;
}

export interface HostFeedbackRecord {
  id: string;
  tournamentId: string;
  hostUid: string;
  fromUid: string;
  fromName: string;
  rating: number; // 1..5
  comment: string;
  createdAt: number;
}

export interface HostProfileRecord {
  uid: string;
  displayName: string;
  tournamentsHosted: number;
  tournamentsCompleted: number;
  tournamentsCancelled: number;
  disputesResolved: number;
  abuseReportsCount: number;
  feedbackCount: number;
  ratingSum: number;
  averageRating: number;
  updatedAt: number;
}

export interface NotificationItem {
  id: string;
  type:
    | "registration"
    | "starting_soon"
    | "match_assigned"
    | "check_in"
    | "match_result"
    | "dispute"
    | "round_advanced"
    | "announcement"
    | "completed"
    | "cancelled";
  title: string;
  body: string;
  tournamentId?: string;
  matchId?: string;
  href?: string;
  read: boolean;
  createdAt: number;
}
