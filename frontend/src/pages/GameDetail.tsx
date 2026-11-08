import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { api, useLookups } from '../api';
import GameForm from '../components/GameForm';
import LineupFilter from '../components/LineupFilter';
import MatchList from '../components/MatchList';
import { formatDate, joinNames, percent } from '../format';
import { categories, formatScore } from '../scoring';

export default function GameDetail() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const { playerName } = useLookups();

  // The selected lineup lives in the URL (?players=a,b) so it survives refresh and the back button.
  const [params, setParams] = useSearchParams();
  const selected = (params.get('players') ?? '').split(',').filter(Boolean);
  const lineup = [...selected].sort();
  const setSelected = (ids: string[]) =>
    setParams(ids.length ? { players: ids.join(',') } : {}, { replace: true });

  const game = useQuery({ queryKey: ['game', id], queryFn: () => api.game(id) });
  const fullBoard = useQuery({ queryKey: ['leaderboard', id, ''], queryFn: () => api.leaderboard(id) });
  const allMatches = useQuery({ queryKey: ['matches', 'game', id, ''], queryFn: () => api.gameMatches(id) });
  const board = useQuery({
    queryKey: ['leaderboard', id, lineup.join(',')],
    queryFn: () => api.leaderboard(id, lineup),
  });
  const matches = useQuery({
    queryKey: ['matches', 'game', id, lineup.join(',')],
    queryFn: () => api.gameMatches(id, lineup),
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['games'] });
    qc.invalidateQueries({ queryKey: ['game', id] });
  };
  const update = useMutation({
    mutationFn: (body: Parameters<typeof api.updateGame>[1]) => api.updateGame(id, body),
    onSuccess: () => {
      refresh();
      setEditing(false);
    },
  });
  const remove = useMutation({
    mutationFn: () => api.deleteGame(id),
    onSuccess: (res) => {
      refresh();
      if (res.result === 'deleted') navigate('/games');
    },
  });

  if (game.isError) return <p className="error">{game.error.message}</p>;
  if (!game.data) return <p className="muted">Loading…</p>;
  const g = game.data;
  const players =
    g.minPlayers || g.maxPlayers
      ? `${g.minPlayers ?? '?'}–${g.maxPlayers ?? '?'} players`
      : 'Any number of players';
  const hasHistory = (allMatches.data?.length ?? 0) > 0;
  const filtering = selected.length > 0;
  const lineupLabel = joinNames(selected.map(playerName));
  const filteredCount = matches.data?.length ?? 0;
  const showScores = board.data?.some((r) => r.averageScore !== null) ?? false;
  const scoreSheet = categories(g);
  const winRule =
    g.winCondition === 'HIGHEST_SCORE' ? 'Highest score wins' : g.winCondition === 'LOWEST_SCORE' ? 'Lowest score wins' : null;

  return (
    <>
      <div className="section-head">
        <div>
          <h1>
            {g.name} {g.archived && <span className="tag">archived</span>}
          </h1>
          <p className="muted small">
            {players}
            {scoreSheet.length > 0 && <> · Score sheet: {scoreSheet.map((c) => c.label).join(', ')}</>}
            {winRule && scoreSheet.length > 0 && <> · {winRule}</>}
          </p>
        </div>
        {!g.archived && (
          <Link to={`/log?game=${g.id}`} className="btn btn-primary">+ Log match</Link>
        )}
      </div>

      {editing ? (
        <div className="card">
          <GameForm
            initial={g}
            submitLabel="Save"
            pending={update.isPending}
            error={update.error?.message}
            onSubmit={(input) => update.mutate(input)}
            onCancel={() => setEditing(false)}
          />
        </div>
      ) : (
        <div className="toolbar">
          <button className="btn btn-ghost btn-sm" onClick={() => setEditing(true)}>Edit</button>
          {g.archived ? (
            <button
              className="btn btn-ghost btn-sm"
              onClick={() =>
                update.mutate({ name: g.name, minPlayers: g.minPlayers, maxPlayers: g.maxPlayers, archived: false })
              }
            >
              Unarchive
            </button>
          ) : (
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => {
                const msg = hasHistory ? `Archive ${g.name}? Its match history is kept.` : `Delete ${g.name}?`;
                if (confirm(msg)) remove.mutate();
              }}
            >
              {hasHistory ? 'Archive' : 'Delete'}
            </button>
          )}
        </div>
      )}

      {fullBoard.data && fullBoard.data.length >= 2 && allMatches.data && (
        <LineupFilter
          players={fullBoard.data}
          matches={allMatches.data}
          selected={selected}
          onChange={setSelected}
        />
      )}

      <section>
        <h2>{filtering ? `Leaderboard: ${lineupLabel}` : 'Leaderboard'}</h2>
        {filtering && matches.data && (
          <p className="muted small">
            {filteredCount === 0
              ? 'No matches with exactly these players.'
              : `${filteredCount} ${filteredCount === 1 ? 'match' : 'matches'} with exactly these players.`}
          </p>
        )}
        {!filtering && board.data?.length === 0 && <p className="muted">Play a match to see the leaderboard.</p>}
        {board.data && board.data.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Player</th>
                  <th className="num">Wins</th>
                  <th className="num">Plays</th>
                  <th className="num">Win %</th>
                  {showScores && <th className="num">Avg</th>}
                  {showScores && <th className="num hide-narrow">Best</th>}
                  <th className="num hide-narrow">Ties</th>
                  <th className="hide-narrow">Last played</th>
                </tr>
              </thead>
              <tbody>
                {board.data.map((r, i) => (
                  <tr key={r.playerId}>
                    <td>{i + 1}</td>
                    <td><Link to={`/players/${r.playerId}`}>{r.playerName}</Link></td>
                    <td className="num">{r.wins}</td>
                    <td className="num">{r.plays}</td>
                    <td className="num">{percent(r.winRate)}</td>
                    {showScores && <td className="num">{formatScore(r.averageScore)}</td>}
                    {showScores && <td className="num hide-narrow">{formatScore(r.bestScore)}</td>}
                    <td className="num hide-narrow">{r.sharedWins}</td>
                    <td className="hide-narrow">{formatDate(r.lastPlayedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="muted small">A tied win counts as a win for every winner; “Ties” shows how many were shared.</p>
      </section>

      <section>
        <h2>{filtering ? 'Matches with exactly these players' : 'Match history'}</h2>
        <MatchList
          matches={matches.data}
          empty={filtering ? 'None yet.' : 'No matches yet.'}
        />
      </section>
    </>
  );
}
