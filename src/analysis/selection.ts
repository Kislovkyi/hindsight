import type { Trade } from "../trade.ts";
import { poolOf } from "./currency.ts";

/** A part of the history. Days are written like 2026-06-01, and both ends belong to it. */
export type Selection = { pool?: string; symbol?: string; from?: string; to?: string };

export const dayOf = (date: Date) => date.toISOString().slice(0, 10);

/** A trade belongs to the day on which it was opened, because that is when somebody decided to do it. */
export function belongsTo({ pool, symbol, from, to }: Selection): (trade: Trade) => boolean {
  return (trade) => {
    const day = dayOf(trade.openedAt);
    return (pool === undefined || poolOf(trade) === pool) && (!symbol || trade.symbol === symbol) && (!from || day >= from) && (!to || day <= to);
  };
}
