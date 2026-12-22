import type { Fill, Trade } from "../trade.ts";
import { parseNumber, parseTime, parseUnit } from "./csv.ts";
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
  return isFills ? readFills(rows, mapping) : readClosedTrades(rows, mapping);
}

function readFills(rows: string[][], m: Mapping): Imported {
  const notes: string[] = [];
  const fills: Fill[] = [];
  let skipped = 0;
  const foreignFees = new Set<string>();

  for (const row of rows) {
    const cell = (f: Field) => row[m[f] ?? -1] ?? "";
    const time = parseTime(cell("time"));
    const price = parseNumber(cell("price"));
    const quantity = parseNumber(cell("quantity"));
    const side = readSide(cell("side"));
    const symbol = cell("symbol").toUpperCase();
    if (!time || price === null || quantity === null || !side || !symbol || quantity === 0) {
      skipped++;
      continue;
    }

    let fee = Math.abs(parseNumber(cell("fee")) ?? 0);
    const coin = (cell("feeCoin") || parseUnit(cell("fee"))).toUpperCase();
    if (coin && !symbol.endsWith(coin)) {
      if (symbol.startsWith(coin)) {
        fee *= price;
      } else if (fee > 0) {
        foreignFees.add(coin);
        fee = 0;
      }
    }

    const realized = m.gross === undefined ? undefined : (parseNumber(cell("gross")) ?? undefined);
    fills.push({ time, symbol, side, price, quantity: Math.abs(quantity), fee, realized });
  }

  const { trades, stillOpen } = tradesFromFills(fills);
  if (stillOpen) notes.push(`${plural(stillOpen, "position is", "positions are")} still open and not counted.`);
  if (foreignFees.size) notes.push(`Fees paid in ${[...foreignFees].join(", ")} are not counted, because the file does not say what they were worth.`);
  if (skipped) notes.push(`${plural(skipped, "row", "rows")} without a usable trade skipped.`);
  return { trades, notes };
}

function readClosedTrades(rows: string[][], m: Mapping): Imported {
  const notes: string[] = [];
  const trades: Trade[] = [];
  let skipped = 0;

  for (const row of rows) {
    const cell = (f: Field) => row[m[f] ?? -1] ?? "";
    const number = (f: Field) => parseNumber(cell(f));
    const closedAt = parseTime(cell("closedAt"));
    const symbol = cell("symbol").toUpperCase();
    if (!closedAt || !symbol) {
      skipped++;
      continue;
    }

    const entry = number("entry") ?? 0;
    const exit = number("exit") ?? 0;
    const size = Math.abs(number("quantity") ?? 0);
    const paid = [number("fee"), number("openFee"), number("closeFee")].reduce<number>((sum, x) => sum + Math.abs(x ?? 0), 0);
    const costs = paid - (number("swap") ?? 0) + (number("funding") ?? 0);
    const reported = number("net");
    const gross = number("gross");

    const closing = readPositionSide(cell("closingSide"));
    let side = closing ? opposite(closing) : readPositionSide(cell("side"));
    const result = reported ?? (gross === null ? null : gross - costs);
    if (!side && result !== null && entry && exit) side = exit > entry === result + costs > 0 ? "long" : "short";
    side ??= "long";

    const net = result ?? (exit - entry) * size * (side === "long" ? 1 : -1) - costs;
    trades.push({ symbol, side, openedAt: parseTime(cell("openedAt")) ?? closedAt, closedAt, size, entry, exit, costs, net });
  }

  if (skipped) notes.push(`${plural(skipped, "row", "rows")} without a usable trade skipped.`);
  if (m.openedAt === undefined) notes.push("The file has no opening times, so holding times are unknown and hours refer to the close.");
  return { trades: trades.sort((a, b) => a.closedAt.getTime() - b.closedAt.getTime()), notes };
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
