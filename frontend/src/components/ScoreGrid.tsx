import { formatScore } from '../scoring';
import type { StatDefinition } from '../types';

/** Raw input text per player per category key (strings so fields can be blank while typing). */
export type ScoreInputs = Record<string, Record<string, string>>;

interface Props {
  categories: StatDefinition[];
  players: { id: string; name: string }[];
  totals: Record<string, number>;
  winners: string[];
  /** Editable grid when given; read-only otherwise. */
  values?: ScoreInputs;
  onChange?: (playerId: string, key: string, value: string) => void;
  /** Read-only values (saved match stats). */
  readValues?: Record<string, Record<string, unknown>>;
  /** Keep the result secret until the reveal: no crown, no highlight, totals masked. */
  hideTotals?: boolean;
}

/** Score pad: categories down the side, one column per player, live Total row, crown on the winner. */
export default function ScoreGrid({
  categories,
  players,
  totals,
  winners: shownWinners,
  values,
  onChange,
  readValues,
  hideTotals,
}: Props) {
  const editable = !!onChange;
  const winners = hideTotals ? [] : shownWinners;
  return (
    <div className="score-wrap">
      <table className="score-grid">
        <thead>
          <tr>
            <th className="corner" />
            {players.map((p) => (
              <th key={p.id} className={winners.includes(p.id) ? 'win-col' : ''}>
                <span className="crown" aria-hidden>{winners.includes(p.id) ? '👑' : ''}</span>
                <span className="player-name">{p.name}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {categories.map((c) => (
            <tr key={c.key}>
              <th scope="row">{c.label}</th>
              {players.map((p) => (
                <td key={p.id} className={winners.includes(p.id) ? 'win-col' : ''}>
                  {editable ? (
                    <input
                      type="number"
                      inputMode="numeric"
                      value={values?.[p.id]?.[c.key] ?? ''}
                      onChange={(e) => onChange!(p.id, c.key, e.target.value)}
                      onFocus={(e) => e.target.select()}
                      aria-label={`${p.name} ${c.label}`}
                    />
                  ) : (
                    formatScore(typeof readValues?.[p.id]?.[c.key] === 'number' ? (readValues[p.id][c.key] as number) : 0)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            {players.map((p) => (
              <td key={p.id} className={winners.includes(p.id) ? 'win-col' : ''}>
                {hideTotals ? (
                  <span className="masked-total" aria-label="hidden until the reveal">?</span>
                ) : (
                  formatScore(totals[p.id] ?? 0)
                )}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
