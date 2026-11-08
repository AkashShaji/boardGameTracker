import { useState } from 'react';
import { Link } from 'react-router';
import { useLookups } from '../api';
import { formatDateTime } from '../format';
import { categories, formatScore, hasScores, total } from '../scoring';
import type { Match } from '../types';
import ScoreGrid from './ScoreGrid';

interface Props {
  matches: Match[] | undefined;
  showGame?: boolean;
  empty?: string;
}

export default function MatchList({ matches, showGame = false, empty = 'No matches yet.' }: Props) {
  const { playerName, gameName, game: gameOf } = useLookups();
  const [open, setOpen] = useState<string | null>(null);
  if (!matches) return <p className="muted">Loading…</p>;
  if (matches.length === 0) return <p className="muted">{empty}</p>;

  return (
    <ul className="match-list">
      {matches.map((m) => {
        const game = gameOf(m.gameId);
        const scored = !!game && hasScores(game, m);
        const totals = scored ? Object.fromEntries(m.participants.map((p) => [p.playerId, total(game, p.stats)])) : {};
        const winners = m.participants.filter((p) => p.winner);
        const result =
          winners.length === 0 ? 'No winner' : winners.length > 1 ? `Tie (${winners.length})` : null;
        // Winners first, then by score (best first) when there are scores.
        const lowest = game?.winCondition === 'LOWEST_SCORE';
        const ordered = [...m.participants].sort(
          (a, b) =>
            Number(b.winner) - Number(a.winner) ||
            (scored ? (lowest ? totals[a.playerId] - totals[b.playerId] : totals[b.playerId] - totals[a.playerId]) : 0),
        );
        return (
          <li key={m.id} className="card match">
            <div className="match-head">
              <div>
                {showGame && (
                  <Link to={`/games/${m.gameId}`} className="match-game">
                    {gameName(m.gameId)}
                  </Link>
                )}
                <span className="muted small">{formatDateTime(m.playedAt)}</span>
              </div>
              <div className="match-actions">
                {result && <span className="tag">{result}</span>}
                <Link to={`/matches/${m.id}/edit`} className="small">Edit</Link>
              </div>
            </div>
            <div className="chips">
              {ordered.map((p) => (
                <Link
                  key={p.playerId}
                  to={`/players/${p.playerId}`}
                  className={`chip static${p.winner ? ' winner' : ''}`}
                >
                  {p.winner && '🏆 '}
                  {playerName(p.playerId)}
                  {scored && <span className="chip-score">{formatScore(totals[p.playerId])}</span>}
                </Link>
              ))}
            </div>
            {scored && (
              <>
                <button
                  type="button"
                  className="link-button small"
                  aria-expanded={open === m.id}
                  onClick={() => setOpen(open === m.id ? null : m.id)}
                >
                  {open === m.id ? 'Hide scores' : 'Show scores'}
                </button>
                {open === m.id && (
                  <ScoreGrid
                    categories={categories(game)}
                    players={ordered.map((p) => ({ id: p.playerId, name: playerName(p.playerId) }))}
                    totals={totals}
                    winners={winners.map((w) => w.playerId)}
                    readValues={Object.fromEntries(m.participants.map((p) => [p.playerId, p.stats]))}
                  />
                )}
              </>
            )}
            {m.notes && <p className="notes">{m.notes}</p>}
          </li>
        );
      })}
    </ul>
  );
}
