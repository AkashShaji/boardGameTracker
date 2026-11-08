import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from '../api';
import { formatDate, percent } from '../format';

export default function PlayerDetail() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [renaming, setRenaming] = useState<string | null>(null);

  const player = useQuery({ queryKey: ['player', id], queryFn: () => api.player(id) });
  const stats = useQuery({ queryKey: ['playerStats', id], queryFn: () => api.playerStats(id) });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['players'] });
    qc.invalidateQueries({ queryKey: ['player', id] });
    qc.invalidateQueries({ queryKey: ['leaderboard'] });
  };
  const update = useMutation({
    mutationFn: (body: { name: string; archived?: boolean }) => api.updatePlayer(id, body),
    onSuccess: () => {
      refresh();
      setRenaming(null);
    },
  });
  const remove = useMutation({
    mutationFn: () => api.deletePlayer(id),
    onSuccess: (res) => {
      refresh();
      if (res.result === 'deleted') navigate('/players');
    },
  });

  if (player.isError) return <p className="error">{player.error.message}</p>;
  if (!player.data) return <p className="muted">Loading…</p>;
  const p = player.data;
  const s = stats.data;

  const submitRename = (e: FormEvent) => {
    e.preventDefault();
    if (renaming?.trim()) update.mutate({ name: renaming.trim() });
  };

  return (
    <>
      {renaming !== null ? (
        <form onSubmit={submitRename} className="inline-form">
          <input value={renaming} onChange={(e) => setRenaming(e.target.value)} autoFocus />
          <button className="btn btn-primary" disabled={update.isPending}>Save</button>
          <button type="button" className="btn btn-ghost" onClick={() => setRenaming(null)}>Cancel</button>
        </form>
      ) : (
        <h1>
          {p.name} {p.archived && <span className="tag">archived</span>}
        </h1>
      )}
      {update.error && <p className="error">{update.error.message}</p>}

      {renaming === null && (
        <div className="toolbar">
          <button className="btn btn-ghost btn-sm" onClick={() => setRenaming(p.name)}>Rename</button>
          {p.archived ? (
            <button className="btn btn-ghost btn-sm" onClick={() => update.mutate({ name: p.name, archived: false })}>
              Unarchive
            </button>
          ) : (
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => {
                const msg = (s?.plays ?? 0) > 0
                  ? `Archive ${p.name}? Their match history is kept.`
                  : `Delete ${p.name}?`;
                if (confirm(msg)) remove.mutate();
              }}
            >
              {(s?.plays ?? 0) > 0 ? 'Archive' : 'Delete'}
            </button>
          )}
        </div>
      )}

      {s && (
        <>
          <div className="stat-row">
            <div className="card stat"><span className="stat-value">{s.plays}</span><span className="muted small">Plays</span></div>
            <div className="card stat"><span className="stat-value">{s.wins}</span><span className="muted small">Wins</span></div>
            <div className="card stat"><span className="stat-value">{percent(s.winRate)}</span><span className="muted small">Win rate</span></div>
          </div>

          <section>
            <h2>By game</h2>
            {s.games.length === 0 ? (
              <p className="muted">Hasn't played anything yet.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Game</th>
                      <th className="num">Wins</th>
                      <th className="num">Plays</th>
                      <th className="num">Win %</th>
                      <th className="hide-narrow">Last played</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.games.map((g) => (
                      <tr key={g.gameId}>
                        <td><Link to={`/games/${g.gameId}`}>{g.gameName}</Link></td>
                        <td className="num">{g.wins}</td>
                        <td className="num">{g.plays}</td>
                        <td className="num">{percent(g.winRate)}</td>
                        <td className="hide-narrow">{formatDate(g.lastPlayedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </>
  );
}
