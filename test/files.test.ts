// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { decode, readText } from "../src/import/file.ts";

// All numbers here are invented. Only the shape is that of the real exports.
const BINANCE = `Date(UTC),Symbol,Side,Price,Quantity,Amount,Fee,Fee Coin,Realized Profit,Quote Asset
2026-02-03 10:00:00,BTCUSDT,BUY,90000,0.01,900,0.36,USDT,0,USDT
2026-02-03 10:20:00,BTCUSDT,SELL,91000,0.01,910,0.364,USDT,10,USDT
2026-02-03 11:00:00,ETHUSDT,SELL,3000,0.5,1500,0.001,BNB,0,USDT`;

const BYBIT = `Contracts,Closing Direction,Qty,Entry Price,Exit Price,Closed P&L,Exit Type,Filled/Settlement Time(UTC+0),Create Time
SOLUSDT,Sell,10,180,185,49.1,Trade,2026-02-03 12:30:00,2026-02-03 12:00:00
SOLUSDT,Buy,10,185,190,-50.9,Trade,2026-02-03 13:30:00,2026-02-03 13:00:00`;

const MT5 = `<html><body><table>
<tr><th>Zeit</th><th>Position</th><th>Symbol</th></tr>
<tr><td>2026.02.03 10:00:00</td><td>1001</td><td>EURUSD</td><td>buy</td><td class="hidden" colspan="8"></td><td>0.10</td><td>1.08000</td><td></td><td></td><td>2026.02.03 11:00:00</td><td>1.08300</td><td>-0.70</td><td>-0.10</td><td colspan="2">1 030.00</td></tr>
<tr><td>2026.02.03 10:00:00</td><td>2001</td><td>EURUSD</td><td>buy</td><td>0.10 / 0.10</td><td>market</td><td></td><td></td><td>2026.02.03 10:00:00</td><td>filled</td><td></td></tr>
</table></body></html>`;

describe("readText", () => {
  it("reads trades from Binance and says what it leaves out", () => {
    const result = readText(BINANCE);
    if (result.kind !== "ready") throw new Error(result.kind);
    expect(result.trades).toHaveLength(1);
    expect(result.trades[0]).toMatchObject({ symbol: "BTCUSDT", side: "long", net: 10 - 0.724 });
    expect(result.notes.join(" ")).toMatch(/1 position is still open/);
    expect(result.notes.join(" ")).toMatch(/Fees paid in BNB/);
  });

  it("knows that a closing sell at Bybit was a long", () => {
    const result = readText(BYBIT);
    if (result.kind !== "ready") throw new Error(result.kind);
    expect(result.trades.map((t) => [t.side, t.net])).toEqual([
      ["long", 49.1],
      ["short", -50.9],
    ]);
    expect(result.trades[0]!.openedAt.toISOString()).toBe("2026-02-03T12:00:00.000Z");
  });

  it("reads a MetaTrader 5 report in any language and skips the orders", () => {
    const result = readText(MT5);
    if (result.kind !== "ready") throw new Error(result.kind);
    expect(result.trades).toHaveLength(1);
    expect(result.trades[0]).toMatchObject({ symbol: "EURUSD", side: "long", size: 0.1, entry: 1.08, exit: 1.083 });
    expect(result.trades[0]!.net).toBeCloseTo(1029.2);
    expect(result.trades[0]!.costs).toBeCloseTo(0.8);
  });

  it("asks when it does not know the columns", () => {
    const result = readText("When,What,How much\n2026-02-03,BTC,12\n2026-02-04,BTC,-3");
    expect(result).toMatchObject({ kind: "needs-mapping", header: ["When", "What", "How much"] });
  });

  it("says what to do with an Excel file", () => {
    expect(readText("PK\u0003\u0004")).toMatchObject({ kind: "failed", reason: expect.stringContaining("Save it as CSV") });
  });
});

describe("decode", () => {
  it("reads the UTF-16 that MetaTrader writes", () => {
    const bytes = new Uint8Array([0xff, 0xfe, ...[..."€ok"].flatMap((c) => [c.charCodeAt(0) & 0xff, c.charCodeAt(0) >> 8])]);
    expect(decode(bytes).replace("\uFEFF", "")).toBe("€ok");
  });
});
