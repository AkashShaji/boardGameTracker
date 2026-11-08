import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { api } from '../api';
import MatchList from '../components/MatchList';
import { formatDate } from '../format';

export default function Home() {
  const recent = useQuery({ queryKey: ['matches', 'recent'], queryFn: () => api.recentMatches(10) });
  const games = useQuery({ queryKey: ['games', 'active'], queryFn: () => api.games() });

  return (
    <>
      <Link to="/log" className="btn btn-primary btn-block hero">+ Log a match</Link>

      <section>
        <div className="section-head">
          <h2>Games</h2>
          <Link to="/games" className="small">All games →</Link>
        </div>
        {games.data && games.data.length === 0 && (
          <p className="muted">No games yet. <Link to="/games">Add your first game</Link>.</p>
        )}
        <div className="game-grid">
          {games.data?.slice(0, 6).map((g) => (
            <Link key={g.id} to={`/games/${g.id}`} className="card game-tile">
              <strong>{g.name}</strong>
              <span className="muted small">
                {g.matchCount} {g.matchCount === 1 ? 'play' : 'plays'} · {formatDate(g.lastPlayedAt)}
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <h2>Recent matches</h2>
        <MatchList matches={recent.data} showGame empty="Nothing logged yet. Log your first match!" />
      </section>
    </>
  );
}
