import { useLookups } from '../api';
import { joinNames } from '../format';
import type { LeaderboardRow, Match } from '../types';

interface Props {
  /** Everyone who has played this game (the unfiltered leaderboard). */
  players: LeaderboardRow[];
  /** All matches of this game, used to suggest common lineups. */
  matches: Match[];
  selected: string[];
  onChange: (playerIds: string[]) => void;
}

const lineupKey = (ids: string[]) => [...ids].sort().join(',');

/**
 * Pick a set of players to see stats for only the matches that had exactly those players
 * (no one missing, no one extra).
 */
export default function LineupFilter({ players, matches, selected, onChange }: Props) {
  const { playerName } = useLookups();
  const selectedKey = lineupKey(selected);

  const toggle = (pid: string) =>
    onChange(selected.includes(pid) ? selected.filter((x) => x !== pid) : [...selected, pid]);

  // The most frequent lineups of 2+ players, as one-tap shortcuts.
  const counts = new Map<string, number>();
  for (const m of matches) {
    if (m.participants.length < 2) continue;
    const key = lineupKey(m.participants.map((p) => p.playerId));
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const common = [...counts.entries()]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  return (
    <div className="card lineup-filter">
      <div className="section-head">
        <h2 className="no-margin">Compare players</h2>
        {selected.length > 0 && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange([])}>
            Clear
          </button>
        )}
      </div>
      <p className="muted small">
        Pick players to see only the matches played by exactly that group.
      </p>
      <div className="chips">
        {players.map((p) => (
          <button
            type="button"
            key={p.playerId}
            className={`chip${selected.includes(p.playerId) ? ' selected' : ''}`}
            onClick={() => toggle(p.playerId)}
          >
            {p.playerName}
          </button>
        ))}
      </div>
      {common.length > 0 && (
        <div className="common-lineups">
          <span className="muted small">Common groups:</span>
          {common.map(([key, n]) => (
            <button
              type="button"
              key={key}
              className={`link-button small${key === selectedKey ? ' active' : ''}`}
              onClick={() => onChange(key.split(','))}
            >
              {joinNames(key.split(',').map(playerName))} ({n})
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
