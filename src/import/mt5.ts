import type { Trade } from "../trade.ts";
import { parseNumber, parseTime } from "./csv.ts";
import type { Imported } from "./table.ts";

/**
 * The account history report of MetaTrader 5, saved as HTML. Headings are translated into the
 * language of the terminal, so this goes by the shape of the rows instead: the table of
 * positions is the only one with two times, and "buy" and "sell" stay English everywhere.
 *
 * time, position, symbol, type, volume, price, S/L, T/P, time, price, commission, swap, profit
 */
export function readMt5Report(html: string): Imported | null {
  const document = new DOMParser().parseFromString(html, "text/html");
  const trades: Trade[] = [];

  for (const row of document.querySelectorAll("tr")) {
    const cells = [...row.querySelectorAll("td")].filter((td) => !td.classList.contains("hidden")).map((td) => td.textContent?.trim() ?? "");
    if (cells.length < 13) continue;
    const [opened, , symbol, type, volume, entry, , , closed, exit, commission, swap, profit] = cells as [
      string, string, string, string, string, string, string, string, string, string, string, string, string,
    ];
    const openedAt = parseTime(opened);
    const closedAt = parseTime(closed);
    if (!openedAt || !closedAt || !/^(buy|sell)$/i.test(type)) continue;

    const costs = -((parseNumber(commission) ?? 0) + (parseNumber(swap) ?? 0));
    trades.push({
      symbol,
      side: /buy/i.test(type) ? "long" : "short",
      openedAt,
      closedAt,
      size: parseNumber(volume) ?? 0,
      entry: parseNumber(entry) ?? 0,
      exit: parseNumber(exit) ?? 0,
      costs,
      net: (parseNumber(profit) ?? 0) - costs,
    });
  }

  if (!trades.length) return null;
  trades.sort((a, b) => a.closedAt.getTime() - b.closedAt.getTime());
  return { trades, notes: ["Times are the server time of your broker."] };
}
