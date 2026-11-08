import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { api } from '../api';
import GameForm from '../components/GameForm';
import { formatDate } from '../format';

export default function GamesPage() {
  const [showArchived, setShowArchived] = useState(false);
  const [adding, setAdding] = useState(false);
  const qc = useQueryClient();
  const games = useQuery({
    queryKey: ['games', showArchived ? 'all' : 'active'],
    queryFn: () => api.games(showArchived),
  });
  const create = useMutation({
    mutationFn: api.createGame,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['games'] });
      setAdding(false);
    },
  });

  return (
    <>
      <div className="section-head">
        <h1>Games</h1>
        {!adding && <button className="btn" onClick={() => setAdding(true)}>+ Add game</button>}
      </div>

      {adding && (
        <div className="card">
          <GameForm
            submitLabel="Add game"
            pending={create.isPending}
            error={create.error?.message}
            onSubmit={(input) => create.mutate(input)}
            onCancel={() => setAdding(false)}
          />
        </div>
      )}

      <label className="toggle">
        <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
        Show archived
      </label>

      {games.data?.length === 0 && <p className="muted">No games yet.</p>}
      <ul className="list">
        {games.data?.map((g) => (
          <li key={g.id}>
            <Link to={`/games/${g.id}`} className="card row-link">
              <span>
                <strong>{g.name}</strong>
                {g.archived && <span className="tag">archived</span>}
              </span>
              <span className="muted small">
                {g.matchCount} {g.matchCount === 1 ? 'play' : 'plays'} · last {formatDate(g.lastPlayedAt)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
