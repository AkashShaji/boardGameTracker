import { Link, NavLink, Route, Routes } from 'react-router';
import Home from './pages/Home';
import GamesPage from './pages/GamesPage';
import GameDetail from './pages/GameDetail';
import PlayersPage from './pages/PlayersPage';
import PlayerDetail from './pages/PlayerDetail';
import LogMatch from './pages/LogMatch';

export default function App() {
  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand" aria-label="Game Tracker home">
          🎲<span className="brand-text"> Game Tracker</span>
        </Link>
        <nav>
          <NavLink to="/games">Games</NavLink>
          <NavLink to="/players">Players</NavLink>
          <Link to="/log" className="btn btn-primary btn-sm" aria-label="Log a match">
            + Log<span className="hide-narrow">&nbsp;match</span>
          </Link>
        </nav>
      </header>
      <main className="container">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/games" element={<GamesPage />} />
          <Route path="/games/:id" element={<GameDetail />} />
          <Route path="/players" element={<PlayersPage />} />
          <Route path="/players/:id" element={<PlayerDetail />} />
          {/* Distinct keys so going from /log to an edit (e.g. from the reveal) remounts and loads the match. */}
          <Route path="/log" element={<LogMatch key="new" />} />
          <Route path="/matches/:id/edit" element={<LogMatch key="edit" />} />
          <Route path="*" element={<p>Page not found. <Link to="/">Go home</Link></p>} />
        </Routes>
      </main>
    </>
  );
}
