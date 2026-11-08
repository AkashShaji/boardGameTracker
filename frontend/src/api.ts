import { useQuery } from '@tanstack/react-query';
import type {
  DeleteResult,
  Game,
  GameSummary,
  LeaderboardRow,
  Match,
  MatchRequest,
  Player,
  PlayerStats,
  ScoreTemplate,
  StatDefinition,
  WinCondition,
} from './types';

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    // Spring returns problem+json with a human-readable "detail".
    let message = `${res.status} ${res.statusText}`;
    try {
      const problem = await res.json();
      if (problem?.detail) message = problem.detail;
    } catch {
      /* not JSON */
    }
    throw new Error(message);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

const lineupQuery = (players: string[]) =>
  players.length ? `?players=${players.map(encodeURIComponent).join(',')}` : '';

export const api = {
  players: (includeArchived = false) =>
    request<Player[]>('GET', `/api/players?includeArchived=${includeArchived}`),
  player: (id: string) => request<Player>('GET', `/api/players/${id}`),
  playerStats: (id: string) => request<PlayerStats>('GET', `/api/players/${id}/stats`),
  createPlayer: (name: string) => request<Player>('POST', '/api/players', { name }),
  updatePlayer: (id: string, body: { name: string; archived?: boolean }) =>
    request<Player>('PUT', `/api/players/${id}`, body),
  deletePlayer: (id: string) => request<DeleteResult>('DELETE', `/api/players/${id}`),

  games: (includeArchived = false) =>
    request<GameSummary[]>('GET', `/api/games?includeArchived=${includeArchived}`),
  game: (id: string) => request<Game>('GET', `/api/games/${id}`),
  createGame: (body: GameInput) => request<Game>('POST', '/api/games', body),
  updateGame: (id: string, body: GameInput & { archived?: boolean }) =>
    request<Game>('PUT', `/api/games/${id}`, body),
  deleteGame: (id: string) => request<DeleteResult>('DELETE', `/api/games/${id}`),
  /** With `players`, only matches played by exactly those players count (head-to-head). */
  leaderboard: (gameId: string, players: string[] = []) =>
    request<LeaderboardRow[]>('GET', `/api/games/${gameId}/leaderboard${lineupQuery(players)}`),
  gameMatches: (gameId: string, players: string[] = []) =>
    request<Match[]>('GET', `/api/games/${gameId}/matches${lineupQuery(players)}`),

  scoreTemplates: () => request<ScoreTemplate[]>('GET', '/api/score-templates'),

  recentMatches: (limit = 10) => request<Match[]>('GET', `/api/matches?limit=${limit}`),
  match: (id: string) => request<Match>('GET', `/api/matches/${id}`),
  logMatch: (gameId: string, body: MatchRequest) =>
    request<Match>('POST', `/api/games/${gameId}/matches`, body),
  updateMatch: (id: string, body: MatchRequest) => request<Match>('PUT', `/api/matches/${id}`, body),
  deleteMatch: (id: string) => request<void>('DELETE', `/api/matches/${id}`),
};

export interface GameInput {
  name: string;
  minPlayers: number | null;
  maxPlayers: number | null;
  /** Omit to leave the score sheet unchanged on update. */
  statDefinitions?: StatDefinition[];
  winCondition?: WinCondition;
  tiebreaker?: string;
}

/** Lookup tables for showing names next to ids; includes archived items so history still resolves. */
export function useLookups() {
  const players = useQuery({ queryKey: ['players', 'all'], queryFn: () => api.players(true) });
  const games = useQuery({ queryKey: ['games', 'all'], queryFn: () => api.games(true) });
  return {
    playerName: (id: string) => players.data?.find((p) => p.id === id)?.name ?? '…',
    gameName: (id: string) => games.data?.find((g) => g.id === id)?.name ?? '…',
    game: (id: string) => games.data?.find((g) => g.id === id),
  };
}
