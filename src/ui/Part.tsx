import { useEffect, useMemo, useRef } from "react";
import { poolOf } from "../analysis/currency.ts";
import { dayOf, type Selection } from "../analysis/selection.ts";
import type { Trade } from "../trade.ts";

type Props = { history: Trade[]; currencies: [pool: string, count: number][]; selection: Selection; onChange: (selection: Selection) => void };

/** What a pool of results is called in a sentence. */
export const nameOf = (pool: string) => (pool === "USD" ? "dollars" : pool || "an unknown currency");

/** One symbol or a few months instead of the whole history, and one currency if there are several. */
export function Part({ history, currencies, selection, onChange }: Props) {
  const { pool, symbol, from, to } = selection;
  const { symbols, first, last } = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of history) if (pool === undefined || poolOf(t) === pool) counts.set(t.symbol, (counts.get(t.symbol) ?? 0) + 1);
    const days = history.map((t) => dayOf(t.openedAt)).sort();
    return { symbols: [...counts].sort((a, b) => b[1] - a[1]), first: days[0]!, last: days[days.length - 1]! };
  }, [history, pool]);

  return (
    <div className="part" role="group" aria-label="What to look at">
      {currencies.length > 1 && (
        <label>
          <span>Results in</span>
          <select value={pool} onChange={(e) => onChange({ from, to, pool: e.target.value })}>
            {currencies.map(([name, count]) => (
              <option key={name} value={name}>
                {nameOf(name)} ({count.toLocaleString("en")})
              </option>
            ))}
          </select>
        </label>
      )}
      {symbols.length > 1 && (
        <label>
          <span>Look at</span>
          <select value={symbol ?? ""} onChange={(e) => onChange({ ...selection, symbol: e.target.value || undefined })}>
            <option value="">all {symbols.length} symbols</option>
            {symbols.map(([name, count]) => (
              <option key={name} value={name}>
                {name} ({count.toLocaleString("en")})
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        <span>from</span>
        <Day value={from ?? first} min={first} max={to ?? last} onChange={(day) => onChange({ ...selection, from: day === first ? undefined : day })} />
      </label>
      <label>
        <span>to</span>
        <Day value={to ?? last} min={from ?? first} max={last} onChange={(day) => onChange({ ...selection, to: day === last ? undefined : day })} />
      </label>
      <button type="button" className="link" disabled={!symbol && !from && !to} onClick={() => onChange({ pool })}>
        Everything
      </button>
    </div>
  );
}

/**
 * The browser reports a date after every digit, and on the way to 2026 the year is 0002. So the
 * input keeps what is typed, only days in the range count, and leaving it brings back the last of those.
 */
function Day({ value, min, max, onChange }: { value: string; min: string; max: string; onChange: (day: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const restore = () => {
    if (input.current && input.current.value !== value) input.current.value = value;
  };
  useEffect(restore, [value]);

  return (
    <input
      ref={input}
      type="date"
      defaultValue={value}
      min={min}
      max={max}
      required
      onChange={(e) => e.target.validity.valid && onChange(e.target.value)}
      onBlur={restore}
    />
  );
}
