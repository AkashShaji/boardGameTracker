import { formatScore, hasScores, total } from './scoring';
import type { Game, Match } from './types';

export interface Standing {
  playerId: string;
  total: number;
}

/** One step of the countdown: everyone who finished on the same total, with their shared place (1 = best). */
export interface Place {
  place: number;
  playerIds: string[];
  total: number;
}

/** Players grouped by total, best first, with competition ranking (two tied for 2nd → next is 4th). */
export function rank(game: Game, standings: Standing[]): Place[] {
  const lowest = game.winCondition === 'LOWEST_SCORE';
  const sorted = [...standings].sort((a, b) => (lowest ? a.total - b.total : b.total - a.total));
  const places: Place[] = [];
  sorted.forEach((s, i) => {
    const last = places.at(-1);
    if (last && last.total === s.total) last.playerIds.push(s.playerId);
    else places.push({ place: i + 1, playerIds: [s.playerId], total: s.total });
  });
  return places;
}

/** "1st", "2nd", "3rd", "11th"… */
export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teen ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${n}${suffix}`;
}

interface StoryInput {
  game: Game;
  /** Every saved match of this game (the one being edited is skipped). */
  history: Match[];
  /** When this match was played ("YYYY-MM-DDTHH:mm"); only earlier matches count as history. */
  playedAt: string;
  editingId?: string;
  standings: Standing[];
  winnerId: string;
  nameOf: (id: string) => string;
}

const time = (s: string) => (s ? new Date(s).getTime() : Date.now());

/**
 * Up to two short lines that make the win feel like a moment: a new record, a first win,
 * a streak, a streak snapped, or how close it was. Most remarkable first.
 */
export function story({ game, history, playedAt, editingId, standings, winnerId, nameOf }: StoryInput): string[] {
  const when = time(playedAt);
  const before = history
    .filter((m) => m.id !== editingId && time(m.playedAt) < when)
    .sort((a, b) => time(b.playedAt) - time(a.playedAt)); // newest first
  const lines: string[] = [];
  const winnerName = nameOf(winnerId);
  const lowest = game.winCondition === 'LOWEST_SCORE';
  const myTotal = standings.find((s) => s.playerId === winnerId)!.total;

  // Game record: best total anyone has ever posted.
  const pastTotals = before
    .filter((m) => hasScores(game, m))
    .flatMap((m) => m.participants.map((p) => total(game, p.stats)));
  if (pastTotals.length > 0) {
    const record = lowest ? Math.min(...pastTotals) : Math.max(...pastTotals);
    if (lowest ? myTotal < record : myTotal > record) {
      lines.push(`New ${game.name} record! Previous best was ${formatScore(record)}.`);
    }
  }

  // Matches this player sat in, newest first.
  const playedBy = (pid: string) => before.filter((m) => m.participants.some((p) => p.playerId === pid));
  const wonBy = (m: Match, pid: string) => m.participants.some((p) => p.playerId === pid && p.winner);
  const streakOf = (pid: string) => {
    let n = 0;
    for (const m of playedBy(pid)) {
      if (!wonBy(m, pid)) break;
      n++;
    }
    return n;
  };

  const mine = playedBy(winnerId);
  if (mine.length === 0) {
    lines.push(`Won on ${winnerName}'s very first game of ${game.name}!`);
  } else if (!mine.some((m) => wonBy(m, winnerId))) {
    lines.push(`${winnerName}'s first ${game.name} win, after ${mine.length} ${mine.length === 1 ? 'try' : 'tries'}!`);
  } else {
    const streak = streakOf(winnerId) + 1;
    if (streak >= 2) lines.push(`${streak} wins in a row 🔥`);
  }

  // Someone else at the table had a run going.
  const broken = standings
    .filter((s) => s.playerId !== winnerId)
    .map((s) => ({ pid: s.playerId, streak: streakOf(s.playerId) }))
    .filter((x) => x.streak >= 2)
    .sort((a, b) => b.streak - a.streak)[0];
  if (broken) lines.push(`Snapped ${nameOf(broken.pid)}'s ${broken.streak}-game win streak.`);

  // How close was it?
  const others = standings.filter((s) => s.playerId !== winnerId).map((s) => s.total);
  if (others.length > 0) {
    const runnerUp = lowest ? Math.min(...others) : Math.max(...others);
    const margin = Math.abs(myTotal - runnerUp);
    if (margin > 0) {
      const pts = `${formatScore(margin)} ${margin === 1 ? 'point' : 'points'}`;
      // "Close" = within 2 points, or within 3% of the winning total for high-scoring games.
      const close = margin <= Math.max(2, Math.abs(myTotal) * 0.03);
      lines.push(close ? `Won by just ${pts}. Phew!` : `Won by ${pts}.`);
    }
  }

  return lines.slice(0, 2);
}
