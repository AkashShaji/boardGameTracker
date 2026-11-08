export function formatDate(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** Alphabetical, joined as "Ann & Bob" or "Ann, Bob & Cy". */
export function joinNames(names: string[]): string {
  const sorted = [...names].sort((a, b) => a.localeCompare(b));
  return sorted.length <= 2 ? sorted.join(' & ') : `${sorted.slice(0, -1).join(', ')} & ${sorted.at(-1)}`;
}

export function percent(rate: number): string {
  return `${Math.round(rate * 100)}%`;
}

/** Current local time in the "YYYY-MM-DDTHH:mm" format a datetime-local input expects. */
export function nowForInput(): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}
