import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, type GameInput } from '../api';
import { categories, makeKey } from '../scoring';
import type { ScoreTemplate, StatDefinition, WinCondition } from '../types';

interface Initial {
  name: string;
  minPlayers: number | null;
  maxPlayers: number | null;
  statDefinitions?: StatDefinition[];
  winCondition?: WinCondition;
  tiebreaker?: string | null;
}

interface Props {
  initial?: Initial;
  submitLabel: string;
  pending?: boolean;
  error?: string;
  onSubmit: (input: GameInput) => void;
  onCancel?: () => void;
}

/** A score-category row; `key` is null until saved (generated from the label on submit). */
interface Row {
  key: string | null;
  label: string;
}

const toNum = (s: string) => (s.trim() === '' ? null : Number(s));

const WIN_OPTIONS: { value: WinCondition; label: string }[] = [
  { value: 'MANUAL', label: 'I pick the winners' },
  { value: 'HIGHEST_SCORE', label: 'Highest score wins' },
  { value: 'LOWEST_SCORE', label: 'Lowest score wins' },
];

export default function GameForm({ initial, submitLabel, pending, error, onSubmit, onCancel }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [min, setMin] = useState(initial?.minPlayers?.toString() ?? '');
  const [max, setMax] = useState(initial?.maxPlayers?.toString() ?? '');
  const [winCondition, setWinCondition] = useState<WinCondition>(initial?.winCondition ?? 'MANUAL');
  const [rows, setRows] = useState<Row[]>(
    categories(initial).map((d) => ({ key: d.key, label: d.label })),
  );
  const [tiebreaker, setTiebreaker] = useState(initial?.tiebreaker ?? '');
  const templates = useQuery({ queryKey: ['scoreTemplates'], queryFn: api.scoreTemplates, staleTime: Infinity });

  // Non-score stats (future use) pass through untouched.
  const otherDefs = (initial?.statDefinitions ?? []).filter((d) => !categories({ statDefinitions: [d] }).length);
  const scored = winCondition !== 'MANUAL';
  const filledRows = rows.filter((r) => r.key || r.label.trim());
  const missingCategories = scored && filledRows.length === 0;
  const blankLabel = filledRows.some((r) => !r.label.trim());

  const applyTemplate = (t: ScoreTemplate) => {
    setWinCondition(t.winCondition);
    setTiebreaker(t.tiebreaker ?? '');
    setRows(categories(t).map((d) => ({ key: d.key, label: d.label })));
  };
  const suggested = templates.data?.find((t) => t.name.toLowerCase() === name.trim().toLowerCase());

  const setRow = (i: number, label: string) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, label } : r)));
  const move = (i: number, dir: -1 | 1) =>
    setRows((rs) => {
      const j = i + dir;
      if (j < 0 || j >= rs.length) return rs;
      const copy = [...rs];
      [copy[i], copy[j]] = [copy[j], copy[i]];
      return copy;
    });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const taken = new Set([...otherDefs.map((d) => d.key), ...filledRows.flatMap((r) => (r.key ? [r.key] : []))]);
    const scoreDefs: StatDefinition[] = filledRows.map((r) => {
      const key = r.key ?? makeKey(r.label, taken);
      taken.add(key);
      return { key, label: r.label.trim(), type: 'NUMBER', scope: 'PLAYER', aggregate: 'SUM' };
    });
    onSubmit({
      name: name.trim(),
      minPlayers: toNum(min),
      maxPlayers: toNum(max),
      statDefinitions: [...otherDefs, ...scoreDefs],
      winCondition,
      tiebreaker: tiebreaker.trim(),
    });
  };

  return (
    <form onSubmit={submit} className="form">
      <label>
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} required autoFocus placeholder="e.g. Catan" />
      </label>
      <div className="form-row">
        <label>
          Min players
          <input type="number" min={1} value={min} onChange={(e) => setMin(e.target.value)} placeholder="any" />
        </label>
        <label>
          Max players
          <input type="number" min={1} value={max} onChange={(e) => setMax(e.target.value)} placeholder="any" />
        </label>
      </div>

      <fieldset className="scoring">
        <legend>How is the winner decided?</legend>
        {suggested && filledRows.length === 0 && (
          <button type="button" className="btn btn-sm template-suggest" onClick={() => applyTemplate(suggested)}>
            Use the built-in {suggested.name} score sheet
          </button>
        )}
        <div className="segmented">
          {WIN_OPTIONS.map((o) => (
            <label key={o.value} className={winCondition === o.value ? 'active' : ''}>
              <input
                type="radio"
                name="winCondition"
                value={o.value}
                checked={winCondition === o.value}
                onChange={() => setWinCondition(o.value)}
              />
              {o.label}
            </label>
          ))}
        </div>

        {scored && (
          <>
            <p className="muted small">
              Score categories, in score-pad order. They add up to each player's total.
            </p>
            <ol className="category-list">
              {rows.map((r, i) => (
                <li key={r.key ?? `new-${i}`}>
                  <input
                    value={r.label}
                    onChange={(e) => setRow(i, e.target.value)}
                    placeholder="Category name"
                    aria-label={`Category ${i + 1}`}
                  />
                  <button type="button" className="icon-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">↑</button>
                  <button type="button" className="icon-btn" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label="Move down">↓</button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
                    aria-label={`Remove ${r.label || 'category'}`}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ol>
            <div className="form-actions">
              <button type="button" className="btn btn-sm" onClick={() => setRows((rs) => [...rs, { key: null, label: '' }])}>
                + Add category
              </button>
              {filledRows.length === 0 &&
                templates.data
                  ?.filter((t) => t !== suggested)
                  .map((t) => (
                    <button type="button" key={t.name} className="btn btn-ghost btn-sm" onClick={() => applyTemplate(t)}>
                      Use {t.name} sheet
                    </button>
                  ))}
            </div>
            <label>
              Tiebreaker <span className="muted small">(shown when top scores tie)</span>
              <input
                value={tiebreaker}
                onChange={(e) => setTiebreaker(e.target.value)}
                placeholder="e.g. Most unused food tokens"
              />
            </label>
            {missingCategories && <p className="muted small">Add at least one category.</p>}
          </>
        )}
      </fieldset>

      {error && <p className="error">{error}</p>}
      <div className="form-actions">
        <button className="btn btn-primary" disabled={pending || !name.trim() || missingCategories || blankLabel}>
          {submitLabel}
        </button>
        {onCancel && <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
