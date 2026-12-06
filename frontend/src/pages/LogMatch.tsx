import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { api } from '../api';
import { joinNames, nowForInput } from '../format';
import ScoreGrid, { type ScoreInputs } from '../components/ScoreGrid';
import WinnerReveal from '../components/WinnerReveal';
import { rank, story, type Place } from '../reveal';
import { categories, decidesWinners, formatScore, hasScores, leaders } from '../scoring';
import type { Match, MatchRequest } from '../types';

interface Seat {
  playerId: string;
  winner: boolean;
}

interface RevealState {
  match: Match;
  places: Place[];
  story: string[];
  /** The saved request, so a tiebreaker pick can re-save with different winners. */
  body: MatchRequest;
}

const parse = (s: string | undefined) => {
  const n = Number(s);
  return s === undefined || s.trim() === '' || !Number.isFinite(n) ? 0 : n;
};

/** Remembered per device: whether running totals stay hidden until the reveal (on unless turned off). */
const HIDE_KEY = 'bgt.hideTotals';
const readHidePref = () => {
  try {
    return localStorage.getItem(HIDE_KEY) !== '0';
  } catch {
    return true;
  }
};
const writeHidePref = (hide: boolean) => {
  try {
    localStorage.setItem(HIDE_KEY, hide ? '1' : '0');
  } catch {
    /* storage unavailable: preference just isn't remembered */
  }
};

/** Log a new match (/log?game=ID) or edit an existing one (/matches/:id/edit). */
export default function LogMatch() {
  const { id: matchId } = useParams();
  const editing = Boolean(matchId);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [gameId, setGameId] = useState(params.get('game') ?? '');
  const [seats, setSeats] = useState<Seat[]>([]);
  const [scores, setScores] = useState<ScoreInputs>({});
  /** True when the user chose to skip the score sheet and pick winners by hand. */
  const [skipScores, setSkipScores] = useState(false);
  /** On a tie: which of the tied players won the tiebreaker (null = all of them share the win). */
  const [tieChoice, setTieChoice] = useState<string[] | null>(null);
  const [playedAt, setPlayedAt] = useState(nowForInput());
  const [notes, setNotes] = useState('');
  const [newPlayer, setNewPlayer] = useState('');
  const [newGame, setNewGame] = useState('');
  const [loaded, setLoaded] = useState(!editing);
  /** Keep totals and the crown hidden while scoring, so the result lands at the reveal. Off when editing. */
  const [hideTotals, setHideTotals] = useState(() => !editing && readHidePref());
  /** Set once a "Reveal winner" save succeeds: the overlay plays from this frozen snapshot. */
  const [reveal, setReveal] = useState<RevealState | null>(null);

  const games = useQuery({ queryKey: ['games', 'all'], queryFn: () => api.games(true) });
  const players = useQuery({ queryKey: ['players', 'all'], queryFn: () => api.players(true) });
  const templates = useQuery({ queryKey: ['scoreTemplates'], queryFn: api.scoreTemplates, staleTime: Infinity });
  const existing = useQuery({
    queryKey: ['match', matchId],
    queryFn: () => api.match(matchId!),
    enabled: editing,
  });
  // Past matches of this game, for the reveal's "new record" / "3 in a row" lines.
  const history = useQuery({
    queryKey: ['matches', 'game', gameId, ''],
    queryFn: () => api.gameMatches(gameId),
    enabled: Boolean(gameId),
  });

  // Prefill the form once when editing (needs the game to know its score sheet).
  useEffect(() => {
    if (!editing || !existing.data || !games.data || loaded) return;
    const m = existing.data;
    const g = games.data.find((x) => x.id === m.gameId);
    setGameId(m.gameId);
    setSeats(m.participants.map((p) => ({ playerId: p.playerId, winner: p.winner })));
    setPlayedAt(m.playedAt.slice(0, 16));
    setNotes(m.notes ?? '');
    if (g && hasScores(g, m)) {
      const inputs: ScoreInputs = {};
      for (const p of m.participants) {
        inputs[p.playerId] = Object.fromEntries(
          categories(g).map((c) => [c.key, typeof p.stats[c.key] === 'number' ? String(p.stats[c.key]) : '']),
        );
      }
      setScores(inputs);
      setTieChoice(m.participants.filter((p) => p.winner).map((p) => p.playerId));
    } else if (g && categories(g).length > 0) {
      setSkipScores(true);
    }
    setLoaded(true);
  }, [editing, existing.data, games.data, loaded]);

  const addPlayer = useMutation({
    mutationFn: api.createPlayer,
    onSuccess: (p) => {
      qc.invalidateQueries({ queryKey: ['players'] });
      setSeats((s) => [...s, { playerId: p.id, winner: false }]);
      setNewPlayer('');
    },
  });
  const addGame = useMutation({
    mutationFn: (name: string) => {
      // A new game named like a built-in template (e.g. "Wingspan") gets its score sheet.
      const t = templates.data?.find((x) => x.name.toLowerCase() === name.toLowerCase());
      return api.createGame({
        name,
        minPlayers: null,
        maxPlayers: null,
        ...(t && { statDefinitions: t.statDefinitions, winCondition: t.winCondition, tiebreaker: t.tiebreaker ?? '' }),
      });
    },
    onSuccess: (g) => {
      qc.invalidateQueries({ queryKey: ['games'] });
      setGameId(g.id);
      setNewGame('');
    },
  });
  const save = useMutation({
    mutationFn: (body: MatchRequest) =>
      editing ? api.updateMatch(matchId!, body) : api.logMatch(gameId, body),
    onSuccess: () => qc.invalidateQueries(),
  });
  /** Re-saves the revealed match with the tiebreaker's winner(s). */
  const settle = useMutation({
    mutationFn: ({ id, body }: { id: string; body: MatchRequest }) => api.updateMatch(id, body),
    onSuccess: (m) => {
      qc.invalidateQueries();
      setReveal((r) => (r ? { ...r, match: m } : r));
    },
  });
  const remove = useMutation({
    mutationFn: () => api.deleteMatch(matchId!),
    onSuccess: () => {
      qc.invalidateQueries();
      navigate(`/games/${gameId}`);
    },
  });

  if (editing && existing.isError) return <p className="error">{existing.error.message}</p>;
  if (!loaded || !games.data || !players.data) return <p className="muted">Loading…</p>;

  const game = games.data.find((g) => g.id === gameId);
  const selectableGames = games.data.filter((g) => !g.archived || g.id === gameId);
  const seatOf = (pid: string) => seats.find((s) => s.playerId === pid);
  const nameOf = (pid: string) => players.data.find((p) => p.id === pid)?.name ?? '…';
  const visiblePlayers = players.data.filter((p) => !p.archived || seatOf(p.id));

  const togglePlayer = (pid: string) =>
    setSeats((s) => (seatOf(pid) ? s.filter((x) => x.playerId !== pid) : [...s, { playerId: pid, winner: false }]));
  const toggleWinner = (pid: string) =>
    setSeats((s) => s.map((x) => (x.playerId === pid ? { ...x, winner: !x.winner } : x)));

  // ---- Score sheet ----
  const cats = categories(game);
  const showGrid = !!game && cats.length > 0 && !skipScores;
  const autoWinners = showGrid && decidesWinners(game);
  const anyScore = seats.some((s) => cats.some((c) => (scores[s.playerId]?.[c.key] ?? '').trim() !== ''));
  const totals = seats.map((s) => ({
    playerId: s.playerId,
    total: cats.reduce((sum, c) => sum + parse(scores[s.playerId]?.[c.key]), 0),
  }));
  const top = autoWinners && anyScore && game ? leaders(game, totals) : [];
  const tied = top.length > 1;
  const chosenTie = tied ? top.filter((pid) => tieChoice?.includes(pid)) : [];
  const winnerIds: string[] = autoWinners
    ? tied
      ? chosenTie.length > 0 ? chosenTie : top
      : top
    : seats.filter((s) => s.winner).map((s) => s.playerId);

  const toggleTieWinner = (pid: string) => {
    const current = chosenTie.length > 0 ? chosenTie : top;
    const next = current.includes(pid) ? current.filter((x) => x !== pid) : [...current, pid];
    if (next.length > 0) setTieChoice(next);
  };

  const winners = seats.filter((s) => winnerIds.includes(s.playerId));
  const outcome =
    winners.length === 0
      ? 'No winner selected — this will be saved with no winner (e.g. a co-op loss).'
      : winners.length === 1
        ? `${nameOf(winners[0].playerId)} wins.`
        : `Tie between ${joinNames(winners.map((w) => nameOf(w.playerId)))}.`;

  let countProblem: string | null = null;
  if (game?.minPlayers && seats.length < game.minPlayers) countProblem = `${game.name} needs at least ${game.minPlayers} players.`;
  if (game?.maxPlayers && seats.length > game.maxPlayers) countProblem = `${game.name} allows at most ${game.maxPlayers} players.`;

  const canSave =
    Boolean(gameId) && seats.length > 0 && !countProblem && !save.isPending && (!autoWinners || anyScore);

  // Totals are secret until the reveal (only for games that score themselves).
  const secret = autoWinners && hideTotals;
  const setHide = (hide: boolean) => {
    setHideTotals(hide);
    writeHidePref(hide);
  };

  const withScores = showGrid && anyScore;
  const body: MatchRequest = {
    playedAt: playedAt || null,
    notes: notes.trim() || null,
    participants: seats.map((s) => ({
      playerId: s.playerId,
      winner: winnerIds.includes(s.playerId),
      stats: withScores
        ? Object.fromEntries(cats.map((c) => [c.key, parse(scores[s.playerId]?.[c.key])]))
        : {},
    })),
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    if (!secret || !game) {
      save.mutate(body, { onSuccess: (m) => navigate(`/games/${m.gameId}`) });
      return;
    }
    // Reveal mode: save first (so closing the app mid-reveal loses nothing), then play the reveal.
    // The story is worked out now, from history that doesn't include this match yet.
    const places = rank(game, totals);
    const lines =
      history.data && places[0].playerIds.length === 1
        ? story({
            game,
            history: history.data,
            playedAt,
            editingId: matchId,
            standings: totals,
            winnerId: places[0].playerIds[0],
            nameOf,
          })
        : [];
    save.mutate(body, { onSuccess: (m) => setReveal({ match: m, places, story: lines, body }) });
  };

  /** Tiebreaker picked in the reveal (or "keep it a tie"): re-save with these winners. */
  const pickWinners = (ids: string[]) => {
    if (!reveal) return;
    const next = {
      ...reveal.body,
      participants: reveal.body.participants.map((p) => ({ ...p, winner: ids.includes(p.playerId) })),
    };
    setReveal({ ...reveal, body: next });
    settle.mutate({ id: reveal.match.id, body: next });
  };

  const leaveReveal = (to: string) => {
    setReveal(null);
    navigate(to);
  };

  const submitNewPlayer = () => newPlayer.trim() && addPlayer.mutate(newPlayer.trim());
  const submitNewGame = () => newGame.trim() && addGame.mutate(newGame.trim());
  const best = top.length > 0 ? totals.find((t) => t.playerId === top[0])!.total : null;

  return (
    <form onSubmit={submit} className="log-form">
      <h1>{editing ? 'Edit match' : 'Log a match'}</h1>

      <section className="card">
        <h2 className="step"><span>1</span> Game</h2>
        {editing ? (
          <p><strong>{game?.name}</strong></p>
        ) : (
          <>
            <div className="chips">
              {selectableGames.map((g) => (
                <button
                  type="button"
                  key={g.id}
                  className={`chip${g.id === gameId ? ' selected' : ''}`}
                  onClick={() => setGameId(g.id)}
                >
                  {g.name}
                </button>
              ))}
            </div>
            <div className="inline-form">
              <input
                value={newGame}
                onChange={(e) => setNewGame(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), submitNewGame())}
                placeholder="New game…"
              />
              <button type="button" className="btn" onClick={submitNewGame} disabled={!newGame.trim()}>Add</button>
            </div>
            {addGame.error && <p className="error">{addGame.error.message}</p>}
          </>
        )}
      </section>

      <section className="card">
        <h2 className="step"><span>2</span> Who played?</h2>
        <div className="chips">
          {visiblePlayers.map((p) => (
            <button
              type="button"
              key={p.id}
              className={`chip${seatOf(p.id) ? ' selected' : ''}`}
              onClick={() => togglePlayer(p.id)}
            >
              {p.name}
            </button>
          ))}
        </div>
        <div className="inline-form">
          <input
            value={newPlayer}
            onChange={(e) => setNewPlayer(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), submitNewPlayer())}
            placeholder="New player…"
          />
          <button type="button" className="btn" onClick={submitNewPlayer} disabled={!newPlayer.trim()}>Add</button>
        </div>
        {addPlayer.error && <p className="error">{addPlayer.error.message}</p>}
        {countProblem && <p className="error">{countProblem}</p>}
      </section>

      {showGrid && (
        <section className="card">
          <h2 className="step"><span>3</span> Scores</h2>
          {seats.length === 0 ? (
            <p className="muted">Pick the players first.</p>
          ) : (
            <>
              <ScoreGrid
                categories={cats}
                players={seats.map((s) => ({ id: s.playerId, name: nameOf(s.playerId) }))}
                values={scores}
                onChange={(pid, key, value) =>
                  setScores((sc) => ({ ...sc, [pid]: { ...sc[pid], [key]: value } }))
                }
                totals={Object.fromEntries(totals.map((t) => [t.playerId, t.total]))}
                winners={autoWinners ? winnerIds : seats.filter((s) => s.winner).map((s) => s.playerId)}
                hideTotals={secret}
              />
              {autoWinners && !anyScore && <p className="muted small">Enter scores to find the winner.</p>}
              {secret && anyScore && (
                <p className="muted small">🤫 Totals are hidden. Tap <strong>Save &amp; reveal winner</strong> when everyone's scored.</p>
              )}
              {!secret && autoWinners && anyScore && !tied && (
                <p className="small"><strong>{nameOf(top[0])}</strong> wins with {formatScore(best)}.</p>
              )}
              {!secret && tied && (
                <div className="tiebreak">
                  <p className="small">
                    <strong>Tie at {formatScore(best)}</strong> between {joinNames(top.map(nameOf))}.
                    {game?.tiebreaker && <> Tiebreaker: <strong>{game.tiebreaker}</strong>.</>}
                  </p>
                  <p className="muted small">Tap who won the tiebreaker. Leave them all selected if it's still a tie.</p>
                  <div className="chips">
                    {top.map((pid) => (
                      <button
                        type="button"
                        key={pid}
                        className={`chip${winnerIds.includes(pid) ? ' winner' : ''}`}
                        onClick={() => toggleTieWinner(pid)}
                      >
                        {winnerIds.includes(pid) ? '🏆 ' : ''}
                        {nameOf(pid)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
          <div className="score-actions">
            {autoWinners && (
              <button type="button" className="link-button small" onClick={() => setHide(!hideTotals)}>
                {hideTotals ? 'Show running totals' : '🙈 Hide totals until the reveal'}
              </button>
            )}
            <button type="button" className="link-button small" onClick={() => setSkipScores(true)}>
              No scores? Pick winners by hand instead
            </button>
          </div>
        </section>
      )}

      {!autoWinners && (
        <section className="card">
          <h2 className="step"><span>{showGrid ? 4 : 3}</span> Who won? <span className="muted small">tap all winners for a tie</span></h2>
          {seats.length === 0 ? (
            <p className="muted">Pick the players first.</p>
          ) : (
            <>
              <div className="chips">
                {seats.map((s) => (
                  <button
                    type="button"
                    key={s.playerId}
                    className={`chip${s.winner ? ' winner' : ''}`}
                    onClick={() => toggleWinner(s.playerId)}
                  >
                    {s.winner ? '🏆 ' : ''}
                    {nameOf(s.playerId)}
                  </button>
                ))}
              </div>
              <p className="muted small">{outcome}</p>
            </>
          )}
          {skipScores && cats.length > 0 && (
            <button type="button" className="link-button small" onClick={() => setSkipScores(false)}>
              Enter scores instead
            </button>
          )}
        </section>
      )}

      <section className="card form">
        <label>
          When
          <input type="datetime-local" value={playedAt} onChange={(e) => setPlayedAt(e.target.value)} />
        </label>
        <label>
          Notes
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Optional" />
        </label>
      </section>

      {save.error && <p className="error">{save.error.message}</p>}
      <div className="form-actions sticky-actions">
        <button className="btn btn-primary btn-block" disabled={!canSave}>
          {save.isPending ? 'Saving…' : secret ? 'Save & reveal winner 🥁' : editing ? 'Save changes' : 'Save match'}
        </button>
        {editing && (
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => confirm('Delete this match? This cannot be undone.') && remove.mutate()}
          >
            Delete
          </button>
        )}
      </div>

      {reveal && game && (
        <WinnerReveal
          gameName={game.name}
          places={reveal.places}
          nameOf={nameOf}
          story={reveal.story}
          lowestWins={game.winCondition === 'LOWEST_SCORE'}
          tiebreaker={game.tiebreaker}
          winners={reveal.match.participants.filter((p) => p.winner).map((p) => p.playerId)}
          onPickWinners={pickWinners}
          updating={settle.isPending}
          error={settle.error?.message ?? null}
          onDone={() => leaveReveal(`/games/${reveal.match.gameId}`)}
          onEdit={() => leaveReveal(`/matches/${reveal.match.id}/edit`)}
        />
      )}
    </form>
  );
}
