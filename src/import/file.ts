import { parseCsv } from "./csv.ts";
import { isKrakenLedger, isKrakenTrades, readKraken } from "./kraken.ts";
import { readMt5Report } from "./mt5.ts";
import { guessMapping, missingFields, readTable, type Imported, type Mapping } from "./table.ts";

export type ImportResult =
  | ({ kind: "ready" } & Imported)
  | { kind: "needs-mapping"; header: string[]; rows: string[][]; guess: Mapping }
  | { kind: "failed"; reason: string };

/** MetaTrader saves UTF-16, the exchanges UTF-8. */
export function decode(bytes: Uint8Array): string {
  const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe;
  return new TextDecoder(utf16 ? "utf-16le" : "utf-8").decode(bytes);
}

export function readText(text: string): ImportResult {
  if (text.startsWith("PK")) {
    return { kind: "failed", reason: "This is an Excel file. Save it as CSV first, or choose HTML when you export the report from MetaTrader." };
  }
  if (/<table|<html/i.test(text.slice(0, 5000))) {
    const report = readMt5Report(text);
    return report ? { kind: "ready", ...report } : { kind: "failed", reason: "No closed positions found in this report." };
  }

  const table = parseCsv(text);
  // exports often start with a title or an account line: the header is the first wide row
  const width = Math.max(...table.slice(0, 20).map((r) => r.length), 0);
  const start = table.findIndex((r) => r.length >= Math.max(3, width - 1));
  const header = table[start];
  const rows = table.slice(start + 1);
  if (!header || !rows.length) return { kind: "failed", reason: "This file has no rows with trades in it." };

  const names = header.map((name) => name.toLowerCase());
  if (isKrakenLedger(names)) {
    return { kind: "failed", reason: "This is the ledger of Kraken, which has no prices in it. Export the trades instead, they are in the same place." };
  }
  if (isKrakenTrades(names)) {
    const result = readKraken(names, rows);
    return result.trades.length ? { kind: "ready", ...result } : { kind: "failed", reason: `No closed trades found in this file. ${result.notes.join(" ")}`.trim() };
  }

  const guess = guessMapping(header);
  if (missingFields(guess).length) return { kind: "needs-mapping", header, rows, guess };

  const result = readTable(rows, guess);
  return result.trades.length ? { kind: "ready", ...result } : { kind: "needs-mapping", header, rows, guess };
}
