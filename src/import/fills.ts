import { plural } from "../format.ts";
import type { Fill, Trade } from "../trade.ts";

/** Quantities are decimal strings turned into floats, so "flat" needs a tolerance. */
const FLAT = 1e-9;

/** What is left after selling everything on the spot market, because orders are rounded to a step. */
const DUST = 0.001;

/** However much was paid in fees, somebody who still has more than this has not sold everything. */
const LARGEST_REST = 0.02;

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
  /** What the fees are in units of the base asset. */
  feesInCoins: number;
};

type Options = {
  spot?: boolean;
  /**
   * The fee may have been taken in coins and not in money, and the file does not say so. Who buys 1 BTC
   * has only 0.996 of them then. Selling those is selling everything, and no position of 0.004 is left.
   */
  feeInCoins?: boolean;
};

/**
 * Turns executions into round trips. A trade starts when a position is opened from zero and
 * ends when it is back at zero, however many fills were in between. A fill that goes through
 * zero closes one trade and opens the next. Positions still open at the end are left out.
 *
 * A file can begin in the middle of a position. Its closing fill must not look like the start of a
 * new trade, or everything after it is turned around: long becomes short and wins become losses.
 * The exchange gives it away by booking a profit for it or calling it a closing one, and on the
 * spot market by selling something that has never been bought.
 */
export function tradesFromFills(fills: Fill[], { spot = false, feeInCoins = false }: Options = {}): { trades: Trade[]; stillOpen: number; openedBefore: number } {
  const trades: Trade[] = [];
  let openedBefore = 0;
  const open = new Map<string, Position>();
  // fills of the same second stay in the order of the file, which may have the newest on top
  const newestFirst = fills.length > 1 && fills[0]!.time > fills.at(-1)!.time;
  const ordered = (newestFirst ? fills.toReversed() : [...fills]).sort((a, b) => a.time.getTime() - b.time.getTime());

  for (const fill of ordered) {
    let left = fill.quantity;
    let fee = fill.fee;

    while (left > FLAT) {
      const direction = fill.side === "buy" ? "long" : "short";
      let position = open.get(fill.symbol);
      if (position?.side !== (direction === "long" ? "short" : "long") && ((spot && fill.side === "sell") || ((fill.realized || fill.closing) && left === fill.quantity))) {
        openedBefore++;
        break;
      }
      if (!position) {
        position = {
          side: direction, openedAt: fill.time, size: 0, peak: 0, entryValue: 0, entryQuantity: 0,
          exitValue: 0, exitQuantity: 0, fees: 0, realized: 0, exchangeSaysSo: false, feesInCoins: 0,
        };
        open.set(fill.symbol, position);
      }

      const adding = position.side === direction;
      const quantity = adding ? left : Math.min(left, position.size);
      const share = (fee * quantity) / left;
      position.fees += share;
      position.feesInCoins += share / fill.price;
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

      const fees = feeInCoins ? Math.min(position.feesInCoins, LARGEST_REST * position.peak) : 0;
      if (!adding && position.size <= fees + (spot ? DUST * position.peak : FLAT)) {
        trades.push(close(fill, position));
        open.delete(fill.symbol);
      }
    }
  }

  return { trades, stillOpen: open.size, openedBefore };
}

/** What the reader of a report should know about positions that are only partly in the file. */
export function notesAbout({ stillOpen, openedBefore }: { stillOpen: number; openedBefore: number }): string[] {
  const notes: string[] = [];
  if (stillOpen) notes.push(`${plural(stillOpen, "position is", "positions are")} still open and not counted.`);
  if (openedBefore) notes.push(`${plural(openedBefore, "fill closes a position", "fills close positions")} from before this file begins and cannot be counted.`);
  return notes;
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
    currency: fill.currency,
  };
}
