import type { Fill, Trade } from "../trade.ts";

/** Quantities are decimal strings turned into floats, so "flat" needs a tolerance. */
const FLAT = 1e-9;

type Position = {
  side: "long" | "short";
  openedAt: Date;
  size: number;
  peak: number;
  entryValue: number;
  entryQuantity: number;
  exitValue: number;
  exitQuantity: number;
  fees: number;
  realized: number;
  exchangeSaysSo: boolean;
};

/**
 * Turns executions into round trips. A trade starts when a position is opened from zero and
 * ends when it is back at zero, however many fills were in between. A fill that goes through
 * zero closes one trade and opens the next. Positions still open at the end are left out.
 */
export function tradesFromFills(fills: Fill[]): { trades: Trade[]; stillOpen: number } {
  const trades: Trade[] = [];
  const open = new Map<string, Position>();
  const ordered = fills.map((fill, index) => ({ fill, index })).sort((a, b) => a.fill.time.getTime() - b.fill.time.getTime() || a.index - b.index);

  for (const { fill } of ordered) {
    let left = fill.quantity;
    let fee = fill.fee;

    while (left > FLAT) {
      const direction = fill.side === "buy" ? "long" : "short";
      let position = open.get(fill.symbol);
      if (!position) {
        position = {
          side: direction, openedAt: fill.time, size: 0, peak: 0, entryValue: 0, entryQuantity: 0,
          exitValue: 0, exitQuantity: 0, fees: 0, realized: 0, exchangeSaysSo: false,
        };
        open.set(fill.symbol, position);
      }

      const adding = position.side === direction;
      const quantity = adding ? left : Math.min(left, position.size);
      const share = (fee * quantity) / left;
      position.fees += share;
      fee -= share;

      if (adding) {
        position.size += quantity;
        position.peak = Math.max(position.peak, position.size);
        position.entryValue += quantity * fill.price;
        position.entryQuantity += quantity;
      } else {
        position.size -= quantity;
        position.exitValue += quantity * fill.price;
        position.exitQuantity += quantity;
        if (fill.realized !== undefined) {
          position.realized += fill.realized;
          position.exchangeSaysSo = true;
        }
      }
      left -= quantity;

      if (position.size <= FLAT) {
        trades.push(close(fill, position));
        open.delete(fill.symbol);
      }
    }
  }

  return { trades, stillOpen: open.size };
}

function close(fill: Fill, p: Position): Trade {
  const entry = p.entryValue / p.entryQuantity;
  const exit = p.exitValue / p.exitQuantity;
  const gross = p.exchangeSaysSo ? p.realized : (exit - entry) * p.exitQuantity * (p.side === "long" ? 1 : -1);
  return {
    symbol: fill.symbol,
    side: p.side,
    openedAt: p.openedAt,
    closedAt: fill.time,
    size: p.peak,
    entry,
    exit,
    costs: p.fees,
    net: gross - p.fees,
  };
}
