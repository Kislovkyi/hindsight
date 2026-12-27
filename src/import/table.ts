import type { Fill, Trade } from "../trade.ts";
import { dayOrder, decimalMark, parseNumber, parseTime, parseUnit } from "./csv.ts";
import { tradesFromFills } from "./fills.ts";

/** What a column can mean. */
export const FIELDS = {
  symbol: "Symbol",
  side: "Side",
  closingSide: "Side of the closing order",
  time: "Time of the fill",
  openedAt: "Time opened",
  closedAt: "Time closed",
  price: "Price",
  entry: "Entry price",
  exit: "Exit price",
  quantity: "Quantity",
  fee: "Fee",
  openFee: "Opening fee",
  closeFee: "Closing fee",
  funding: "Funding",
  swap: "Swap",
  feeCoin: "Fee currency",
  net: "Result after costs",
  gross: "Result before costs",
} as const;

export type Field = keyof typeof FIELDS;
export type Mapping = Partial<Record<Field, number>>;

/**
 * Column names seen in the wild, in lower case without spaces and punctuation. Bybit's closed
 * P&L already has the fees taken off, Binance's realized profit has not.
 */
const NAMES: Record<Field, string[]> = {
  symbol: ["symbol", "pair", "market", "contracts", "contract", "instrument", "ticker", "futures"],
  side: ["side", "type", "direction", "buysell", "action", "positionside"],
  closingSide: ["closingdirection", "closingside"],
  time: ["dateutc", "time", "date", "datetime", "timeutc", "tradetime", "executiontime", "filledtime", "timestamp"],
  openedAt: ["opentime", "opened", "entrytime", "createtime", "createdtime", "openingtime", "openedat", "opendate"],
  closedAt: ["closetime", "closed", "exittime", "filledsettlementtimeutc0", "filledsettlementtime", "tradetimeutc0", "closingtime", "closedat", "closedate"],
  price: ["price", "avgprice", "executionprice", "filledprice", "fillprice", "avgfilledprice"],
  entry: ["entryprice", "avgentryprice", "openprice", "avgopenprice", "averageentryprice"],
  exit: ["exitprice", "avgexitprice", "closeprice", "avgcloseprice", "averageexitprice"],
  quantity: ["quantity", "qty", "size", "volume", "executed", "amountbase", "filledqty", "closedsize", "lots", "maxopeninterest"],
  fee: ["fee", "fees", "commission", "tradingfee", "totalfee", "costs"],
  openFee: ["openingfee", "openfee"],
  closeFee: ["closingfee", "closefee"],
  funding: ["fundingfee", "funding"],
  swap: ["swap"],
  feeCoin: ["feecoin", "feecurrency", "commissionasset"],
  net: ["closedpl", "closedpnl", "netpnl", "netprofit", "result", "net"],
  gross: ["realizedprofit", "realizedpnl", "realisedpnl", "profit", "pnl", "pl", "grosspnl"],
};

const normalize = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

export function guessMapping(header: string[]): Mapping {
  const mapping: Mapping = {};
  const names = header.map(normalize);
  for (const field of Object.keys(NAMES) as Field[]) {
    for (const candidate of NAMES[field]) {
      const index = names.indexOf(candidate);
      if (index >= 0 && !Object.values(mapping).includes(index)) {
        mapping[field] = index;
        break;
      }
    }
  }
  // "Trade Time" next to an entry and an exit price is when the trade was closed
  if (mapping.closedAt === undefined && mapping.time !== undefined && mapping.exit !== undefined) {
    mapping.closedAt = mapping.time;
    delete mapping.time;
  }
  return mapping;
}

/** What is missing before the table can be read, in words for the person mapping the columns. */
export function missingFields(m: Mapping): Field[] {
  const has = (f: Field) => m[f] !== undefined;
  if (has("time") && !has("closedAt")) return (["symbol", "side", "price", "quantity"] as Field[]).filter((f) => !has(f));
  const missing = (["symbol", "closedAt"] as Field[]).filter((f) => !has(f));
  if (!has("net") && !has("gross") && !(has("entry") && has("exit") && has("quantity") && has("side"))) missing.push("net");
  return missing;
}

export type Imported = { trades: Trade[]; notes: string[] };

export function readTable(rows: string[][], mapping: Mapping): Imported {
  const isFills = mapping.time !== undefined && mapping.closedAt === undefined;
  const { trades, notes, skipped, sureOfDates } = isFills ? readFills(rows, mapping) : readClosedTrades(rows, mapping);
  if (skipped) notes.push(`${plural(skipped, "row", "rows")} without a usable trade skipped.`);
  if (!sureOfDates) notes.push("Dates like 03/04/2026 were read as the 3rd of April, because nothing in the file says otherwise.");
  return { trades, notes };
}

const NUMBERS = ["price", "entry", "exit", "quantity", "fee", "openFee", "closeFee", "funding", "swap", "net", "gross"] as const satisfies Field[];
const TIMES = ["time", "openedAt", "closedAt"] as const satisfies Field[];

/**
 * How this file writes numbers and dates, and what a minus in front of a fee means. One cell can be
 * read in two ways, a whole column hardly ever.
 */
function readerOf(rows: string[][], m: Mapping) {
  const column = (field: Field) => (m[field] === undefined ? [] : rows.map((row) => row[m[field]!] ?? ""));
  const mark = decimalMark(NUMBERS.flatMap(column));
  const dates = dayOrder(TIMES.flatMap(column));

  /** Some write costs as positive numbers and some as negative ones. The rare sign is what the exchange paid back. */
  const signs = (["fee", "openFee", "closeFee"] as const).flatMap(column).map((cell) => Math.sign(parseNumber(cell, mark) ?? 0));
  const paid = signs.reduce((sum, sign) => sum + sign, 0) < 0 ? -1 : 1;

  return {
    sureOfDates: dates.sure,
    row: (row: string[]) => {
      const cell = (f: Field) => row[m[f] ?? -1] ?? "";
      const number = (f: Field) => parseNumber(cell(f), mark);
      return { cell, number, time: (f: Field) => parseTime(cell(f), dates.order), cost: (f: Field) => (number(f) ?? 0) * paid || 0 };
    },
  };
}

type Rows = Imported & { skipped: number; sureOfDates: boolean };

function readFills(rows: string[][], m: Mapping): Rows {
  const notes: string[] = [];
  const fills: Fill[] = [];
  let skipped = 0;
  let spot = false;
  const foreignFees = new Set<string>();
  const reader = readerOf(rows, m);

  for (const row of rows) {
    const { cell, number, time: timeOf, cost } = reader.row(row);
    const time = timeOf("time");
    const price = number("price");
    let quantity = Math.abs(number("quantity") ?? 0);
    const side = readSide(cell("side"));
    const symbol = cell("symbol").toUpperCase();
    if (!time || price === null || !side || !symbol || quantity === 0) {
      skipped++;
      continue;
    }

    // "0.1BTC" is a quantity on the spot market, and there a fee in BTC is taken off what was bought
    if (m.gross === undefined && isBase(parseUnit(cell("quantity")), symbol)) spot = true;
    let fee = cost("fee");
    const coin = (cell("feeCoin") || parseUnit(cell("fee"))).toUpperCase();
    if (isBase(coin, symbol)) {
      if (m.gross === undefined && side === "buy") {
        spot = true;
        quantity -= fee;
      }
      fee *= price;
    } else if (coin && fee && !symbol.endsWith(coin)) {
      foreignFees.add(coin);
      fee = 0;
    }

    fills.push({ time, symbol, side, price, quantity, fee, realized: m.gross === undefined ? undefined : (number("gross") ?? undefined) });
  }

  const { trades, stillOpen, openedBefore } = tradesFromFills(fills, { spot });
  if (stillOpen) notes.push(`${plural(stillOpen, "position is", "positions are")} still open and not counted.`);
  if (openedBefore) notes.push(`${plural(openedBefore, "fill closes a position", "fills close positions")} from before this file begins and cannot be counted.`);
  if (foreignFees.size) notes.push(`Fees paid in ${[...foreignFees].join(", ")} are not counted, because the file does not say what they were worth.`);
  return { trades, notes, skipped, sureOfDates: reader.sureOfDates };
}

const isBase = (coin: string, symbol: string) => coin !== "" && symbol.startsWith(coin) && !symbol.endsWith(coin);

function readClosedTrades(rows: string[][], m: Mapping): Rows {
  const notes: string[] = [];
  const trades: Trade[] = [];
  let skipped = 0;
  const reader = readerOf(rows, m);

  for (const row of rows) {
    const { cell, number, time, cost } = reader.row(row);
    const closedAt = time("closedAt");
    const symbol = cell("symbol").toUpperCase();
    const reported = number("net");
    const gross = number("gross");
    // a result that cannot be read is not a result of zero
    const unreadable = (cell("net") !== "" && reported === null) || (cell("gross") !== "" && gross === null && reported === null);
    if (!closedAt || !symbol || unreadable) {
      skipped++;
      continue;
    }

    const entry = number("entry") ?? 0;
    const exit = number("exit") ?? 0;
    const size = Math.abs(number("quantity") ?? 0);
    const costs = cost("fee") + cost("openFee") + cost("closeFee") - (number("swap") ?? 0) + (number("funding") ?? 0);

    const closing = readPositionSide(cell("closingSide"));
    let side = closing ? opposite(closing) : readPositionSide(cell("side"));
    const result = reported ?? (gross === null ? null : gross - costs);
    if (!side && result !== null && entry && exit) side = exit > entry === result + costs > 0 ? "long" : "short";
    side ??= "long";

    const net = result ?? (exit - entry) * size * (side === "long" ? 1 : -1) - costs;
    trades.push({ symbol, side, openedAt: time("openedAt") ?? closedAt, closedAt, size, entry, exit, costs, net });
  }

  if (m.openedAt === undefined) notes.push("The file has no opening times, so holding times are unknown and hours refer to the close.");
  trades.sort((a, b) => a.closedAt.getTime() - b.closedAt.getTime());
  return { trades, notes, skipped, sureOfDates: reader.sureOfDates };
}

function readSide(raw: string): Fill["side"] | null {
  if (/^(buy|b|long|bid|kauf|покупка)/i.test(raw)) return "buy";
  if (/^(sell|s|short|ask|verkauf|продажа)/i.test(raw)) return "sell";
  return null;
}

function readPositionSide(raw: string): Trade["side"] | null {
  const side = readSide(raw);
  return side && (side === "buy" ? "long" : "short");
}

const opposite = (side: Trade["side"]) => (side === "long" ? "short" : "long");

export const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en")} ${n === 1 ? one : many}`;
