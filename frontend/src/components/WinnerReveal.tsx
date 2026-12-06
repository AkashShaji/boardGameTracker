import { useEffect, useRef, useState } from 'react';
import { joinNames } from '../format';
import { formatScore } from '../scoring';
import { ordinal, type Place } from '../reveal';

interface Props {
  gameName: string;
  /** Best first; places[0] holds the winner(s). */
  places: Place[];
  nameOf: (id: string) => string;
  /** Flavor lines for a single winner (record, streak…). */
  story: string[];
  lowestWins: boolean;
  tiebreaker: string | null;
  /** Winners as saved. On a tie this changes when a tiebreaker winner is picked. */
  winners: string[];
  onPickWinners: (ids: string[]) => void;
  updating: boolean;
  error: string | null;
  onDone: () => void;
  onEdit: () => void;
}

type Stage = 'intro' | 'lower' | 'final' | 'guess' | 'reveal';

/** How long each beat holds before moving on by itself. "guess" waits for a tap. */
const HOLD: Record<Exclude<Stage, 'guess' | 'reveal'>, number> = { intro: 700, lower: 1100, final: 2000 };
const ROLL_MS = 1300;

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * The match is already saved; this only plays the result. Lower places count down first,
 * then the final two (or more, on ties) appear as unnamed score cards, the table guesses
 * who's who, and both names land at the same moment. Taps advance one beat at a time.
 */
export default function WinnerReveal({
  gameName,
  places,
  nameOf,
  story,
  lowestWins,
  tiebreaker,
  winners,
  onPickWinners,
  updating,
  error,
  onDone,
  onEdit,
}: Props) {
  const [reduced] = useState(reducedMotion);
  const top = places[0];
  const tie = top.playerIds.length > 1;
  // The finalists stay anonymous together: everyone tied for 1st, or 1st plus 2nd place.
  const finalGroups = tie ? [top] : places.slice(0, 2);
  const [cards] = useState(() =>
    shuffle(finalGroups.flatMap((g) => g.playerIds.map((pid) => ({ pid, total: g.total })))),
  );
  const lower = places.slice(finalGroups.length).reverse(); // worst first

  // A tie needs no "Who's who?": matching scores already say it, so the names land right after.
  const stages: Stage[] =
    cards.length < 2
      ? ['intro', 'reveal']
      : ['intro', ...lower.map((): Stage => 'lower'), 'final', ...(tie ? [] : ['guess' as const]), 'reveal'];
  const [step, setStep] = useState(0);
  const stage = stages[step];
  const last = stages.length - 1;
  const done = stage === 'reveal';
  const next = () => setStep((s) => Math.min(s + 1, last));
  const skip = () => setStep(last);

  useEffect(() => {
    if (stage === 'guess' || stage === 'reveal') return;
    const t = setTimeout(() => setStep((s) => Math.min(s + 1, last)), HOLD[stage]);
    return () => clearTimeout(t);
  }, [step, stage, last]);

  useEffect(() => {
    if (done && !reduced) navigator.vibrate?.(tie ? [80, 60, 80] : [60, 40, 160]);
  }, [done, reduced, tie]);

  const primary = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (done) primary.current?.focus();
  }, [done]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDone();
      else if (!done && (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight')) {
        e.preventDefault();
        setStep((s) => Math.min(s + 1, last));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [done, last, onDone]);

  const shownLower = lower.slice(0, Math.min(step, lower.length)).reverse(); // best of the revealed on top
  const cardsVisible = stage === 'final' || stage === 'guess' || stage === 'reveal';
  // Cards that first appear at "final" roll their numbers; skipping straight to the end doesn't.
  const rolling = !reduced && stage === 'final';

  const won = new Set(winners);
  const single = winners.length === 1 ? winners[0] : null;
  const settled = tie && single !== null;
  const heading = (() => {
    if (stage === 'intro' || stage === 'lower') return 'Who won?';
    if (stage === 'final') return cards.length === 2 ? 'The final two…' : `The final ${cards.length}…`;
    if (stage === 'guess') return "Who's who?";
    if (!tie) return `${nameOf(top.playerIds[0])} wins!`;
    return settled ? `${nameOf(single!)} wins the tiebreaker!` : "It's a tie!";
  })();

  return (
    <div
      className="reveal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`${gameName} results`}
      onClick={() => !done && next()}
    >
      {done && single && !reduced && <Confetti key={single} />}
      <div className="reveal-body">
        <p className="reveal-game">{gameName}</p>

        <div className="reveal-heading" aria-live="polite">
          {stage === 'guess' && <span className="drum" aria-hidden>🥁</span>}
          <h2 key={heading} className={done ? 'reveal-headline' : 'reveal-question'}>{heading}</h2>
        </div>

        {cardsVisible && (
          <div className="finalists">
            {cards.map((c) => (
              <FinalistCard
                key={c.pid}
                name={nameOf(c.pid)}
                total={c.total}
                roll={rolling}
                named={done}
                state={!done ? 'hidden' : won.has(c.pid) ? 'won' : 'out'}
              />
            ))}
          </div>
        )}
        {cardsVisible && !done && lowestWins && <p className="muted small reveal-note">Lowest score wins</p>}

        {done && !tie && story.length > 0 && (
          <div className="reveal-stories">
            {story.map((line) => (
              <p key={line} className="reveal-story">{line}</p>
            ))}
          </div>
        )}

        {done && tie && (
          <div className="reveal-tiebreak" onClick={(e) => e.stopPropagation()}>
            <p className="reveal-story">
              Tied at <strong>{formatScore(top.total)}</strong>
              {tiebreaker && <> · Tiebreaker: <strong>{tiebreaker}</strong></>}
            </p>
            <p className="muted small">Who won the tiebreaker?</p>
            <div className="chips">
              {top.playerIds.map((pid) => (
                <button
                  type="button"
                  key={pid}
                  className={`chip${single === pid ? ' winner' : ''}`}
                  onClick={() => onPickWinners([pid])}
                  disabled={updating}
                >
                  {single === pid ? '🏆 ' : ''}
                  {nameOf(pid)}
                </button>
              ))}
              <button
                type="button"
                className={`chip${!settled ? ' selected' : ''}`}
                onClick={() => onPickWinners(top.playerIds)}
                disabled={updating}
              >
                Still a tie
              </button>
            </div>
          </div>
        )}

        {shownLower.length > 0 && (
          <ol className="reveal-list">
            {shownLower.map((p) => (
              <li key={p.place} className="reveal-row">
                <span className="reveal-place">{ordinal(p.place)}</span>
                <span className="reveal-who">{joinNames(p.playerIds.map(nameOf))}</span>
                <span className="reveal-score">{formatScore(p.total)}</span>
              </li>
            ))}
          </ol>
        )}

        {done ? (
          <div className="reveal-actions" onClick={(e) => e.stopPropagation()}>
            {error && <p className="error">{error}</p>}
            <p className="muted small reveal-saved">{updating ? 'Saving…' : '✓ Saved'}</p>
            <button ref={primary} type="button" className="btn btn-primary btn-block" onClick={onDone}>
              Done
            </button>
            <button type="button" className="link-button small" onClick={onEdit}>
              Edit match
            </button>
          </div>
        ) : stage === 'guess' ? (
          <button type="button" className="btn btn-primary btn-block reveal-tap" onClick={(e) => (e.stopPropagation(), next())}>
            Tap to reveal
          </button>
        ) : (
          <p className="reveal-skip muted small">
            Tap to continue ·{' '}
            <button type="button" className="link-button small" onClick={(e) => (e.stopPropagation(), skip())}>
              Skip
            </button>
          </p>
        )}
      </div>
    </div>
  );
}

function FinalistCard({
  name,
  total,
  roll,
  named,
  state,
}: {
  name: string;
  total: number;
  roll: boolean;
  named: boolean;
  state: 'hidden' | 'won' | 'out';
}) {
  // Decided once, at mount, so every card rolls together and lands at the same instant.
  const [rollOnMount] = useState(roll);
  const shown = useCountUp(total, rollOnMount, ROLL_MS);
  return (
    <div className={`finalist is-${state}`}>
      {state === 'won' && <span className="finalist-crown" aria-hidden>👑</span>}
      <span className="finalist-score">{formatScore(shown)}</span>
      {/* Before the reveal the name slot stays empty (but keeps its height) so nothing shifts when names land. */}
      {named ? (
        <span className="finalist-name">{name}</span>
      ) : (
        <span className="finalist-name" aria-hidden>&nbsp;</span>
      )}
    </div>
  );
}

/** Eases from 0 to `target` when `active`; returns `target` straight away otherwise. */
function useCountUp(target: number, active: boolean, ms: number): number {
  const [value, setValue] = useState(active ? 0 : target);
  useEffect(() => {
    if (!active) {
      setValue(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const whole = Number.isInteger(target);
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const v = target * (1 - Math.pow(1 - t, 3));
      setValue(t === 1 ? target : whole ? Math.round(v) : Math.round(v * 10) / 10);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, active, ms]);
  return value;
}

/** A few seconds of confetti on a full-screen canvas; no dependencies, no pointer events. */
function Confetti() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);

    const css = getComputedStyle(document.documentElement);
    const colors = [
      css.getPropertyValue('--win').trim() || '#b7791f',
      css.getPropertyValue('--primary').trim() || '#2f6f5e',
      '#e85d75',
      '#5b8def',
      '#f4c430',
    ];
    const bits = Array.from({ length: Math.min(180, Math.round(w / 4)) }, () => ({
      x: w / 2 + (Math.random() - 0.5) * w * 0.3,
      y: h * 0.35,
      vx: (Math.random() - 0.5) * 14,
      vy: -Math.random() * 14 - 4,
      size: 5 + Math.random() * 6,
      rot: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.3,
      color: colors[Math.floor(Math.random() * colors.length)],
    }));

    let raf = 0;
    const start = performance.now();
    const frame = (now: number) => {
      ctx.clearRect(0, 0, w, h);
      const fade = Math.max(0, 1 - (now - start - 2500) / 1000);
      ctx.globalAlpha = fade;
      for (const b of bits) {
        b.vy += 0.35;
        b.vx *= 0.99;
        b.x += b.vx;
        b.y += b.vy;
        b.rot += b.spin;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);
        ctx.fillStyle = b.color;
        ctx.fillRect(-b.size / 2, -b.size / 4, b.size, b.size / 2);
        ctx.restore();
      }
      if (fade > 0) raf = requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, w, h);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} className="confetti" aria-hidden />;
}
