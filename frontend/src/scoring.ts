import type { Game, Match, StatDefinition } from './types';

/** Score categories: NUMBER stats with PLAYER scope, in sheet order. Mirrors the backend's Scoring. */
export function categories(game: { statDefinitions?: StatDefinition[] } | undefined): StatDefinition[] {
  return (game?.statDefinitions ?? []).filter((d) => d.type === 'NUMBER' && d.scope === 'PLAYER');
}

/** True when the game derives winners from score totals. */
export function decidesWinners(game: Game | undefined): boolean {
  return !!game && game.winCondition !== 'MANUAL' && categories(game).length > 0;
}

/** Sum of the category values; missing or blank values count as 0. */
export function total(game: Game, stats: Record<string, unknown>): number {
  return categories(game).reduce((sum, c) => {
    const v = stats[c.key];
    return sum + (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  }, 0);
}

/** True when the match was logged with scores. */
export function hasScores(game: Game | undefined, match: Match): boolean {
  if (!game) return false;
  const cats = categories(game);
  return match.participants.some((p) => cats.some((c) => typeof p.stats[c.key] === 'number'));
}

/** Ids of the players with the best total (more than one means a tie). Empty when nobody has scores. */
export function leaders(game: Game, totals: { playerId: string; total: number }[]): string[] {
  if (totals.length === 0) return [];
  const lowest = game.winCondition === 'LOWEST_SCORE';
  const best = totals.reduce((b, t) => (lowest ? Math.min(b, t.total) : Math.max(b, t.total)), totals[0].total);
  return totals.filter((t) => t.total === best).map((t) => t.playerId);
}

/** "12" for whole numbers, "12.5" otherwise. */
export function formatScore(n: number | null | undefined): string {
  if (n === null || n === undefined) return '—';
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/** Lowercase slug for a new category key, unique among `taken`. */
export function makeKey(label: string, taken: Set<string>): string {
  const base = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'stat';
  let key = base;
  for (let i = 2; taken.has(key); i++) key = `${base}-${i}`;
  return key;
}
