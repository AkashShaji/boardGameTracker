// Mirrors the Spring Boot API shapes.

export interface Player {
  id: string;
  name: string;
  createdAt: string;
  archived: boolean;
}

export interface StatDefinition {
  key: string;
  label: string;
  type: 'NUMBER' | 'BOOLEAN' | 'TEXT';
  scope: 'PLAYER' | 'MATCH';
  aggregate: 'SUM' | 'AVG' | 'MAX' | 'NONE';
}

export type WinCondition = 'MANUAL' | 'HIGHEST_SCORE' | 'LOWEST_SCORE';

export interface Game {
  id: string;
  name: string;
  minPlayers: number | null;
  maxPlayers: number | null;
  /** NUMBER + PLAYER stats are score categories that add up to the total. */
  statDefinitions: StatDefinition[];
  winCondition: WinCondition;
  tiebreaker: string | null;
  createdAt: string;
  archived: boolean;
}

export interface ScoreTemplate {
  name: string;
  winCondition: WinCondition;
  tiebreaker: string | null;
  statDefinitions: StatDefinition[];
}

export interface GameSummary extends Game {
  matchCount: number;
  lastPlayedAt: string | null;
}

export interface Participant {
  playerId: string;
  winner: boolean;
  stats: Record<string, unknown>;
}

export interface Match {
  id: string;
  gameId: string;
  playedAt: string;
  notes: string | null;
  participants: Participant[];
  stats: Record<string, unknown>;
}

export interface MatchRequest {
  playedAt: string | null;
  notes: string | null;
  participants: { playerId: string; winner: boolean; stats?: Record<string, number> }[];
}

export interface LeaderboardRow {
  playerId: string;
  playerName: string;
  plays: number;
  wins: number;
  sharedWins: number;
  winRate: number;
  lastPlayedAt: string | null;
  /** Only set when the player has matches logged with scores. */
  averageScore: number | null;
  bestScore: number | null;
}

export interface PlayerGameStats {
  gameId: string;
  gameName: string;
  plays: number;
  wins: number;
  sharedWins: number;
  winRate: number;
  lastPlayedAt: string | null;
}

export interface PlayerStats {
  playerId: string;
  playerName: string;
  plays: number;
  wins: number;
  sharedWins: number;
  winRate: number;
  games: PlayerGameStats[];
}

export interface DeleteResult {
  result: 'deleted' | 'archived';
}
