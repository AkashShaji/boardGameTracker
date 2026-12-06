# AGENTS.md

Notes for AI coding agents working in this repo. Read `README.md` first for the stack, how to run it, the data model, the API, score sheets and deployment. This file covers what the README doesn't: workflow, gotchas and conventions.

## Environment

- The repo lives on Windows (`C:\Users\Akash\wsl\boardGameTracker`). WSL sees it as `/mnt/c/Users/Akash/wsl/boardGameTracker`.
- `.claude/launch.json` defines two dev servers, `backend` (Spring Boot on 8080) and `frontend` (Vite on 5173, proxying `/api` to 8080). Start both. The backend takes several seconds to boot, so `/api` calls made before it's up return 500 through the Vite proxy. Reload once it's running. Those errors aren't a bug.
- Frontend typecheck: `cd frontend && npx tsc --noEmit`. The production build is `npm run build`. There's no frontend test suite.
- Backend tests: `cd backend && ./gradlew test`.

## Local data: back it up before testing

- `data/` (gitignored) holds the owner's real local data: players, games and matches as JSON. It isn't throwaway seed data.
- Before any browser test that creates players, games or matches, copy `data/` somewhere temporary. Afterwards, **stop the backend first**, then restore the copy. The backend keeps data in memory and rewrites the files on every change, so restoring while it runs gets overwritten.
- The owner may be using the browser pane at the same time as you. If tool output says they clicked or typed in the page, take a screenshot before acting so you don't undo their changes.

## Git and deploy

- `main` is the default branch and tracks `origin` (`git@github.com:AkashShaji/boardGameTracker.git`). Work on a feature branch and fast-forward `main` when the owner asks.
- **Pushing** has to go through WSL. `.git/config` sets `core.sshCommand` to a key inside WSL (`/home/akash/.ssh/id_ed25519_github`), so a push from Windows Git Bash fails with "Host key verification failed". A plain push through `wsl.exe` can hang with no output on a passphrase prompt, so force SSH into non-interactive mode. Then it either pushes or fails fast:
  ```bash
  MSYS_NO_PATHCONV=1 timeout 60 wsl.exe -e env GIT_SSH_COMMAND="ssh -i /home/akash/.ssh/id_ed25519_github -o UserKnownHostsFile=/home/akash/.ssh/known_hosts -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=15" git -C /mnt/c/Users/Akash/wsl/boardGameTracker push origin main
  ```
  If it fails (for example, the key is locked), ask the owner to run `git push origin main` in a WSL terminal.
- There are no tags, version bumps or changelog. A "release" means pushing `main`, then deploying on the server (below).
- Warnings that LF will be replaced by CRLF are harmless (Windows `core.autocrlf`). `.gitattributes` keeps `deploy/` files LF on purpose, because they run on Linux.
- **The home server doesn't auto-deploy.** After a push, the owner runs `./deploy/bgt update` on the server: git pull, rebuild the jar with the UI bundled in, then restart. Live data is in `/var/lib/boardgametracker` on the server and isn't touched by an update.

## Frontend conventions

- Keep dependencies minimal: React 19, react-router 7 and TanStack Query only. Animations are CSS keyframes, and the confetti is a small hand-written `<canvas>` in `WinnerReveal.tsx`. Don't add animation or UI libraries.
- Colors come from CSS variables on `:root` in `frontend/src/styles.css`, with a dark-mode set under `prefers-color-scheme: dark`. `--win` and `--win-soft` are the gold "winner" colors. Use the tokens, not hard-coded colors.
- It's used mostly on phones at the table. Check layouts at 320px, 375px and ~460px as well as desktop. `.hide-narrow` hides content at 520px and below. The top bar shows "+ Log" under 520px and only the 🎲 under 400px.
- Respect `prefers-reduced-motion`. The reveal keeps its beats (they're pacing, not motion) but drops the number roll, confetti and haptics, and CSS animations and transitions are disabled under that query.
- `localStorage` is only for per-device conveniences, wrapped in try/catch. The one key so far is `bgt.hideTotals`.

## Winner reveal (Log match page)

Applies to games whose winner comes from scores (`winCondition` is not `MANUAL` and there are score categories):

- `frontend/src/pages/LogMatch.tsx`: by default the running totals and the 👑 are hidden while scores are entered (`hideTotals`; the preference is remembered and turned off when editing a match). The submit button becomes "Save & reveal winner 🥁". It **saves first** (a tie is saved as a shared win), and the overlay opens only once the save succeeds, so closing the app mid-reveal loses nothing. The reveal plays from a frozen snapshot (`RevealState`: saved match, places, story lines, request body). The story is computed before the save, from history without the new match.
- `frontend/src/components/WinnerReveal.tsx`: the overlay. Lower places count down from last to 3rd. The **final two** (1st plus 2nd place, or everyone tied for 1st) never get named one at a time: they appear as shuffled, nameless score cards (the name slot is blank but keeps its height) whose scores roll up and land together, then "Who's who?" waits for a tap, and all names drop at the same instant. On a tie for 1st, the matching scores say it all, so "Who's who?" is skipped and the names drop straight after the roll. The winner's card turns gold with a crown and confetti, and the others dim. Lowest-score games say "Lowest score wins" under the cards. Taps, Enter, Space and → advance one beat, "Skip" jumps to the end, and Esc goes to the game page.
- After the reveal the overlay offers **Done** (game page) and **Edit match**. There is no way back to the form, because that could save the match twice. On a tie, a tiebreaker picker in the overlay re-saves the match (`updateMatch`) with the chosen winner, or with everyone for "Still a tie".
- `App.tsx` gives the `/log` and `/matches/:id/edit` routes different `key`s. Without them, going from the reveal to "Edit match" reuses the same `LogMatch` instance and never loads the match.
- `frontend/src/reveal.ts`: pure helpers. `rank()` groups players by total with competition ranking (a tie for 2nd means the next player is 4th). `story()` builds up to two lines from earlier matches of the same game, in priority order: new record, first win or debut win, win streak, snapped streak, winning margin.
- `ScoreGrid` takes `hideTotals` to mask totals and remove the winner highlight.
- Known gap: games with manually picked winners get no reveal.
