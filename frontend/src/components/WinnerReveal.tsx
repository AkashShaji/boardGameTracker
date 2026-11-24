import { useEffect, useRef, useState } from 'react';
import { joinNames } from '../format';
import { formatScore } from '../scoring';
import { ordinal, type Place } from '../reveal';

interface Props {
  gameName: string;
  /** Best first; places[0] holds the winner(s). */
  places: Place[];
  nameOf: (id: string) => string;
  /** Flavor lines for a single winner (record, streak…). May arrive after the overlay opens. */
  story: string[];
  tiebreaker: string | null;
  saving: boolean;
  error: string | null;
  /** Save with the revealed result (a tie is saved as a shared win). */
  onSave: () => void;
  /** Back to the score sheet, totals now visible (also how a tie gets settled). */
  onClose: () => void;
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/**
 * Full-screen countdown: last place first, one place per beat, a drumroll, then the winner
 * lands with their total counting up and confetti. Tap anywhere to skip to the end.
 */
export default function WinnerReveal({ gameName, places, nameOf, story, tiebreaker, saving, error, onSave, onClose }: Props) {
  const [reduced] = useState(reducedMotion);
  const lower = places.slice(1).reverse(); // worst first
  const top = places[0];
  const tie = top.playerIds.length > 1;
  // Stage 0..lower.length = how many lower places are showing; then the drumroll; then the result.
  const drum = lower.length + 1;
  const final = lower.length + 2;
  const [stage, setStage] = useState(reduced ? final : 0);
  const done = stage === final;

  useEffect(() => {
    if (done) return;
    const delay = stage === 0 ? 500 : stage < drum ? 1100 : 1900; // the drumroll holds longest
    const t = setTimeout(() => setStage((s) => s + 1), delay);
    return () => clearTimeout(t);
  }, [stage, done, drum]);

  useEffect(() => {
    if (done && !reduced) navigator.vibrate?.(tie ? [80, 60, 80] : [60, 40, 160]);
  }, [done, reduced, tie]);

  const primary = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (done) primary.current?.focus();
  }, [done]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (!done && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        setStage(final);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [done, final, onClose]);

  const shownTotal = useCountUp(top.total, done && !reduced);
  const shown = lower.slice(0, Math.min(stage, lower.length)).reverse(); // best of the revealed on top

  return (
    <div
      className="reveal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`${gameName} results`}
      onClick={() => !done && setStage(final)}
    >
      {done && !tie && !reduced && <Confetti />}
      <div className="reveal-body">
        <p className="reveal-game">{gameName}</p>

        <div className="reveal-stage" aria-live="polite">
          {!done && stage < drum && <p className="reveal-question">Who won?</p>}
          {stage === drum && (
            <div className="reveal-drum">
              <span className="drum" aria-hidden>🥁</span>
              <p>And the winner is…</p>
            </div>
          )}
          {done && !tie && (
            <div className="reveal-winner">
              <span className="reveal-crown" aria-hidden>👑</span>
              <h2 className="reveal-name">{nameOf(top.playerIds[0])}</h2>
              <p className="reveal-total">{formatScore(shownTotal)}</p>
              {story.map((line) => (
                <p key={line} className="reveal-story">{line}</p>
              ))}
            </div>
          )}
          {done && tie && (
            <div className="reveal-winner">
              <span className="reveal-crown" aria-hidden>🤝</span>
              <h2 className="reveal-name">It's a tie!</h2>
              <p className="reveal-story">
                {joinNames(top.playerIds.map(nameOf))} at <strong>{formatScore(top.total)}</strong>
              </p>
              {tiebreaker && <p className="reveal-story">Tiebreaker: <strong>{tiebreaker}</strong></p>}
            </div>
          )}
        </div>

        {shown.length > 0 && (
          <ol className="reveal-list">
            {shown.map((p) => (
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
            {tie ? (
              <>
                <button ref={primary} type="button" className="btn btn-primary btn-block" onClick={onClose}>
                  Settle the tiebreaker
                </button>
                <button type="button" className="btn btn-block" onClick={onSave} disabled={saving}>
                  {saving ? 'Saving…' : 'Save as a shared win'}
                </button>
              </>
            ) : (
              <>
                <button ref={primary} type="button" className="btn btn-primary btn-block" onClick={onSave} disabled={saving}>
                  {saving ? 'Saving…' : 'Save match'}
                </button>
                <button type="button" className="link-button small" onClick={onClose}>
                  Back to scores
                </button>
              </>
            )}
          </div>
        ) : (
          <p className="reveal-skip muted small">Tap to skip</p>
        )}
      </div>
    </div>
  );
}

/** Eases from 0 to `target` once `active` turns true; returns `target` straight away when inactive. */
function useCountUp(target: number, active: boolean, ms = 900): number {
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
