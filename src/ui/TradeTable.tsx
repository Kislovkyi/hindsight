import { useMemo, useState } from "react";
import { duration, moment, price, type Amount } from "../format.ts";
import type { Trade } from "../trade.ts";

type Key = "closedAt" | "net" | "held";
const PAGE = 25;

export function TradeTable({ trades, dropped, amount }: { trades: Trade[]; dropped: Set<number>; amount: Amount }) {
  const [sort, setSort] = useState<{ key: Key; up: boolean }>({ key: "closedAt", up: false });
  const [shown, setShown] = useState(PAGE);

  const rows = useMemo(() => {
    const measure = (t: Trade) => (sort.key === "net" ? t.net : sort.key === "held" ? t.closedAt.getTime() - t.openedAt.getTime() : t.closedAt.getTime());
    return trades.map((t, i) => ({ t, i })).sort((a, b) => (measure(a.t) - measure(b.t)) * (sort.up ? 1 : -1));
  }, [trades, sort]);

  const heading = (key: Key, label: string, number = false) => (
    <th className={number ? "number" : undefined} aria-sort={sort.key === key ? (sort.up ? "ascending" : "descending") : undefined}>
      <button type="button" onClick={() => setSort({ key, up: sort.key === key ? !sort.up : key === "net" })}>
        {label}
        {sort.key === key && <span aria-hidden>{sort.up ? " ▲" : " ▼"}</span>}
      </button>
    </th>
  );

  return (
    <>
      <div className="scroll">
        <table className="ledger">
          <thead>
            <tr>
              {heading("closedAt", "Closed")}
              <th>Symbol</th>
              <th>Side</th>
              <th className="number">Entry</th>
              <th className="number">Exit</th>
              {heading("held", "Held", true)}
              {heading("net", "Result", true)}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map(({ t, i }) => (
              <tr key={i} className={dropped.has(i) ? "struck" : undefined}>
                <td>{moment(t.closedAt)}</td>
                <td>{t.symbol}</td>
                <td>{t.side}</td>
                <td className="number">{price(t.entry)}</td>
                <td className="number">{price(t.exit)}</td>
                <td className="number">{duration(t.closedAt.getTime() - t.openedAt.getTime())}</td>
                <td className={t.net < 0 ? "number strong red" : "number strong"}>{amount(t.net, { sign: true })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {shown < rows.length && (
        <button type="button" className="link" onClick={() => setShown(shown + 100)}>
          Show more of the {rows.length.toLocaleString("en")} trades
        </button>
      )}
    </>
  );
}
