import type { Trade } from "../trade.ts";

const DOLLARS = new Set(["USD", "USDT", "USDC", "FDUSD", "PYUSD", "RLUSD", "TUSD", "BUSD", "USDP", "DAI"]);

/** What a result can be added to. A stablecoin is a dollar, give or take less than a percent. */
export const poolOf = ({ currency = "" }: Trade) => (DOLLARS.has(currency) ? "USD" : currency);

/**
 * The currencies of a history with the number of trades in each, the most common one first. Without exchange
 * rates nobody can add up euros and bitcoins, so a report is always about one of these.
 */
export function pools(trades: Trade[]): [pool: string, count: number][] {
  const counts = new Map<string, number>();
  for (const trade of trades) counts.set(poolOf(trade), (counts.get(poolOf(trade)) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}

/** The unit for a sum of these trades. Files that do not name it often have it at the end of the symbol. */
export function currencyOf(trades: Trade[]): string {
  const units = new Set<string>();
  for (const { currency, symbol } of trades) units.add(currency ?? /(?:USDT|USDC|FDUSD|BUSD)$/.exec(symbol)?.[0] ?? "");
  const [first = ""] = units;
  if (units.size < 2) return first;
  return [...units].every((unit) => DOLLARS.has(unit)) ? "dollars" : "";
}
