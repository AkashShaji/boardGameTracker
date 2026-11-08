# Board Game Tracker

Personal board game stat tracker: React (Vite + TypeScript) frontend, Spring Boot 4 (Gradle, Java 17) backend, JSON-file storage.

## Run it

Terminal 1, the backend on http://localhost:8080:

```bash
cd backend && ./gradlew bootRun
```

Terminal 2, the frontend on http://localhost:5173 (forwards `/api` to the backend):

```bash
cd frontend && npm install && npm run dev
```

Backend tests: `cd backend && ./gradlew test`

## Data

Stored in `data/` at the repo root (`app.data-dir` in `backend/src/main/resources/application.properties`):

- `players.json`, `games.json`, `matches.json`, each shaped `{ "schemaVersion": 1, "items": [...] }`
- Every change rewrites the whole file via a temp file and an atomic move.
- Storage sits behind `Store<T>`, so `JsonFileStore` can later be replaced with a database.

## Model

- **Player**: global across games.
- **Game**: name, optional min/max players, `statDefinitions` (empty for now, reserved for custom stats).
- **Match**: game, time, notes, and participants `{ playerId, winner, stats }`. Any number of winners: one, a tie, or none (co-op loss).
- Players and games that already have matches are **archived** on delete, not removed.

## API

| Method | Path | |
|---|---|---|
| GET/POST | `/api/players` | `?includeArchived=true` |
| GET/PUT/DELETE | `/api/players/{id}` | DELETE returns `{"result":"deleted"\|"archived"}` |
| GET | `/api/players/{id}/stats` | totals and per-game breakdown |
| GET/POST | `/api/games` | GET returns `matchCount` and `lastPlayedAt` |
| GET/PUT/DELETE | `/api/games/{id}` | |
| GET/POST | `/api/games/{id}/matches` | log a match; GET takes `?players=a,b` (see below) |
| GET | `/api/games/{id}/leaderboard` | wins, plays, win rate, shared wins; takes `?players=a,b` |

`?players=a,b` filters to matches played by **exactly** those players (no one missing, no one extra). The game page's "Compare players" panel uses this for head-to-head stats.
| GET | `/api/matches?limit=10` | recent matches across all games |
| GET/PUT/DELETE | `/api/matches/{id}` | |

Errors come back as `application/problem+json` with a readable `detail`.

## Score sheets

Any game can have a score sheet (Edit game → "How is the winner decided?"):

- **Categories** are `Game.statDefinitions` entries with `type: NUMBER, scope: PLAYER`. Each player's values go in `participant.stats` and add up to their total.
- **`winCondition`**: `MANUAL` (pick winners by hand), `HIGHEST_SCORE` or `LOWEST_SCORE`. With a score-based condition, the log screen fills in totals and the winner as you type. On a tie it shows the game's `tiebreaker` text and you pick which tied player(s) won.
- The backend enforces the rule: winners must have the best total, or be a non-empty subset of the players tied for it. A match can still be logged without scores, with winners picked by hand.
- You can rename or add categories at any time. A category with saved scores can't be removed, since that would change old totals.
- Leaderboards show average and best totals from scored matches.

**Built-in templates** are in `backend/src/main/java/com/boardgametracker/service/ScoreTemplates.java` (served at `GET /api/score-templates`). Wingspan is included. To add another game, add an entry there. The game form offers a template when the game's name matches it, and creating a game with that name from the log screen applies it automatically.
