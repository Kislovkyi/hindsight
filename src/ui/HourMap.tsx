import { useMemo } from "react";
import { WEEKDAYS } from "../analysis/habits.ts";
import type { Trade } from "../trade.ts";

const BLOCK = 2;
const ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first

type Cell = { net: number; count: number };

/** Result by weekday and time of day. Black ink for a surplus, red for a loss, like in a ledger. */
export function HourMap({ trades }: { trades: Trade[] }) {
  const { cells, most } = useMemo(() => {
    const cells = new Map<string, Cell>();
    for (const t of trades) {
      const key = `${t.openedAt.getUTCDay()}-${Math.floor(t.openedAt.getUTCHours() / BLOCK)}`;
      const cell = cells.get(key) ?? { net: 0, count: 0 };
      cells.set(key, { net: cell.net + t.net, count: cell.count + 1 });
    }
    return { cells, most: Math.max(...[...cells.values()].map((c) => Math.abs(c.net)), 1) };
  }, [trades]);

  return (
    <div className="scroll">
      <table className="hours">
        <thead>
          <tr>
            <th />
            {Array.from({ length: 24 / BLOCK }, (_, i) => (
              <th key={i} scope="col">
                {String(i * BLOCK).padStart(2, "0")}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ORDER.map((d) => (
            <tr key={d}>
              <th scope="row">{WEEKDAYS[d]}</th>
              {Array.from({ length: 24 / BLOCK }, (_, i) => {
                const cell = cells.get(`${d}-${i}`);
                if (!cell) return <td key={i} />;
                const strength = 0.08 + 0.92 * Math.sqrt(Math.abs(cell.net) / most);
                return (
                  <td
                    key={i}
                    className={`${cell.net < 0 ? "loss" : "gain"}${strength > 0.5 ? " dark" : ""}`}
                    style={{ "--strength": `${Math.round(strength * 100)}%` } as React.CSSProperties}
                    title={`${cell.count} ${cell.count === 1 ? "trade" : "trades"}`}
                  >
                    {Math.round(cell.net).toLocaleString("en").replace("-", "−")}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
