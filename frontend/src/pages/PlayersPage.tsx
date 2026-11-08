import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { api } from '../api';

export default function PlayersPage() {
  const [showArchived, setShowArchived] = useState(false);
  const [name, setName] = useState('');
  const qc = useQueryClient();
  const players = useQuery({
    queryKey: ['players', showArchived ? 'all' : 'active'],
    queryFn: () => api.players(showArchived),
  });
  const create = useMutation({
    mutationFn: api.createPlayer,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['players'] });
      setName('');
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) create.mutate(name.trim());
  };

  return (
    <>
      <h1>Players</h1>
      <form onSubmit={submit} className="inline-form">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New player name" />
        <button className="btn btn-primary" disabled={!name.trim() || create.isPending}>Add</button>
      </form>
      {create.error && <p className="error">{create.error.message}</p>}

      <label className="toggle">
        <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
        Show archived
      </label>

      {players.data?.length === 0 && <p className="muted">No players yet.</p>}
      <ul className="list">
        {players.data?.map((p) => (
          <li key={p.id}>
            <Link to={`/players/${p.id}`} className="card row-link">
              <strong>{p.name}</strong>
              {p.archived && <span className="tag">archived</span>}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
