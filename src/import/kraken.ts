import type { Fill, Trade } from "../trade.ts";
import { notesAbout, tradesFromFills } from "./fills.ts";
import { splitPair } from "./pairs.ts";
import { finish, readerOf, type Imported } from "./table.ts";

/**
 * Spot and margin trades of Kraken, one row per fill. What the columns mean is written down in
 * https://support.kraken.com/articles/360001184886-how-to-interpret-trades-history-fields
 *
 * Columns can be left out of the export, so only those that are needed have to be there.
 */
export const isKrakenTrades = (header: string[]) => hasAll(header, ["ordertxid", "pair", "time", "type", "price", "vol"]);

/** Kraken offers this file next to the trades. It knows every fee and every deposit, but no prices. */
export const isKrakenLedger = (header: string[]) => hasAll(header, ["refid", "asset", "amount"]);

const hasAll = (header: string[], names: string[]) => names.every((name) => header.includes(name));

export function readKraken(header: string[], rows: string[][]): Imported {
  const column = (name: string) => (header.includes(name) ? header.indexOf(name) : undefined);
  const reader = readerOf(rows, {
    symbol: column("pair"), side: column("type"), time: column("time"), price: column("price"), quantity: column("vol"), fee: column("fee"),
  });
  const spot: Fill[] = [];
  const margin: Fill[] = [];
  let skipped = 0;

  for (const row of rows) {
    const { cell, number, time: timeOf, cost } = reader.row(row);
    const time = timeOf("time");
    const side = cell("side");
    const price = number("price");
    const quantity = number("quantity");
    if (!time || (side !== "buy" && side !== "sell") || price === null || !quantity || !cell("symbol")) {
      skipped++;
      continue;
    }
    const closing = (row[column("misc") ?? -1] ?? "").split(",").includes("closing");
    const borrowed = closing || Number(row[column("margin") ?? -1] || 0) !== 0;
    const [base, currency] = readablePair(cell("symbol"));
    (borrowed ? margin : spot).push({ time, symbol: base + (currency ?? ""), side, price, quantity, fee: cost("fee"), closing, currency });
  }

  // coins that somebody owns and a margin position in the same pair have nothing to do with each other
  const owned = tradesFromFills(spot, { spot: true, feeInCoins: true });
  const borrowed = tradesFromFills(margin);
  const notes = notesAbout({ stillOpen: owned.stillOpen + borrowed.stillOpen, openedBefore: owned.openedBefore + borrowed.openedBefore });
  if (margin.length) notes.push("What it cost to keep margin positions open is not counted, because Kraken has that only in the ledger.");
  if (!header.includes("margin") && !header.includes("misc")) {
    notes.push("The file does not say which trades were on margin, so all of them were read as spot trades.");
  }
  const byClose = (a: Trade, b: Trade) => a.closedAt.getTime() - b.closedAt.getTime();
  return finish({ trades: [...owned.trades, ...borrowed.trades].sort(byClose), notes, skipped, sureOfDates: reader.sureOfDates });
}

/**
 * "XXBTZUSD", "XBTUSD" and "XBT/USD" are all Bitcoin for dollars. The oldest codes have four letters, with an X
 * in front of a coin and a Z in front of a currency. Later ones do not, and the X in XTZ belongs to the name.
 */
export function readablePair(pair: string): [base: string, quote?: string] {
  const old = /^[XZ]([A-Z]{3})[XZ]([A-Z]{3})$/.exec(pair) ?? /^(USDT)Z(USD)$/.exec(pair);
  const [base, quote] = old ? old.slice(1) : pair.includes("/") ? pair.split("/") : splitPair(pair);
  return [readable(base!), quote && readable(quote)];
}

const readable = (code: string) => (code === "XBT" ? "BTC" : code === "XDG" ? "DOGE" : code);
