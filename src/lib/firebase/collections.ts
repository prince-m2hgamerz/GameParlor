export const COLLECTIONS = {
  users: "users",
  userProfiles: "user_profiles",
  games: "games",
  gameCategories: "game_categories",
  gameSessions: "game_sessions",
  gamePlayers: "game_players",
  gameMoves: "game_moves",
  gameResults: "game_results",
  playerStatistics: "player_statistics",
  gameRatings: "game_ratings",
  friendships: "friendships",
  friendRequests: "friend_requests",
  gameInvitations: "game_invitations",
  tournaments: "tournaments",
  tournamentParticipants: "tournamentParticipants",
  tournamentRounds: "tournamentRounds",
  tournamentMatches: "tournamentMatches",
  tournamentDisputes: "tournamentDisputes",
  tournamentInvitations: "tournamentInvitations",
  tournamentStandings: "tournamentStandings",
  tournamentAnnouncements: "tournamentAnnouncements",
  tournamentAuditLogs: "tournamentAuditLogs",
  hostProfiles: "hostProfiles",
  hostFeedback: "hostFeedback",
  achievements: "achievements",
  userAchievements: "user_achievements",
  notifications: "notifications",
  reports: "reports",
  blockedUsers: "blocked_users",
} as const;

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  requirement: string;
}

export const ACHIEVEMENTS_CATALOG: AchievementDef[] = [
  { id: "first_match", title: "First Move", description: "Complete your first match on Parlor.", requirement: "1 match played" },
  { id: "first_win", title: "Checkered Beginning", description: "Win your first match in any game.", requirement: "1 win" },
  { id: "polymath", title: "Table Polymath", description: "Play matches across five distinct board games.", requirement: "5 games played" },
  { id: "streak_3", title: "Warm Hand", description: "Achieve a winning streak of three matches.", requirement: "3 win streak" },
  { id: "chess_tactician", title: "Opening Book", description: "Win a game of Chess against AI or online.", requirement: "1 Chess win" },
  { id: "ludo_champion", title: "Home Triangle", description: "Bring all four Ludo tokens home first.", requirement: "1 Ludo win" },
  { id: "minimax_rival", title: "Solved Grid", description: "Draw or defeat Expert Tic-Tac-Toe AI.", requirement: "Draw/Win vs Expert" },
  { id: "naval_commander", title: "Clear Waters", description: "Sink all five ships in a game of Battleship.", requirement: "1 Battleship win" },
  { id: "tourney_first", title: "Bracket Ready", description: "Complete your first player-hosted tournament.", requirement: "1 tournament played" },
  { id: "tourney_champion", title: "Tournament Champion", description: "Finish 1st in a player-hosted tournament.", requirement: "1 tournament victory" },
  { id: "community_host", title: "Community Host", description: "Successfully host and complete a tournament.", requirement: "1 hosted tournament" },
];

export function computeLevelFromXp(xp: number): { level: number; progressPct: number; nextLevelXp: number } {
  const safeXp = Math.max(0, xp);
  const level = Math.floor(Math.sqrt(safeXp / 100)) + 1;
  const currentBase = (level - 1) * (level - 1) * 100;
  const nextLevelXp = level * level * 100;
  const progressPct = Math.min(100, Math.round(((safeXp - currentBase) / (nextLevelXp - currentBase)) * 100));
  return { level, progressPct, nextLevelXp };
}

export function calculateElo(
  ratingA: number,
  ratingB: number,
  scoreA: number,
  kFactor = 24
): [number, number] {
  const expectedA = 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
  const expectedB = 1 - expectedA;
  const scoreB = 1 - scoreA;
  const newA = Math.round(ratingA + kFactor * (scoreA - expectedA));
  const newB = Math.round(ratingB + kFactor * (scoreB - expectedB));
  return [Math.max(100, newA), Math.max(100, newB)];
}
