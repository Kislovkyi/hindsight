import { describe, expect, it } from "vitest";
import { tradesFromFills } from "../src/import/fills.ts";
import type { Fill } from "../src/trade.ts";

let minute = 0;
const fill = (side: Fill["side"], quantity: number, price: number, more: Partial<Fill> = {}): Fill => ({
  time: new Date(Date.UTC(2026, 0, 5, 10, minute++)),
  symbol: "BTCUSDT",
  side,
  quantity,
  price,
  fee: 0,
  ...more,
});

describe("tradesFromFills", () => {
  it("puts scaling in and out together to one trade", () => {
    const { trades, stillOpen } = tradesFromFills([fill("buy", 1, 100), fill("buy", 1, 110), fill("sell", 0.5, 120), fill("sell", 1.5, 130, { fee: 2 })]);
    expect(stillOpen).toBe(0);
    expect(trades).toHaveLength(1);
    expect(trades[0]).toMatchObject({ side: "long", size: 2, entry: 105, exit: 127.5, costs: 2, net: 43 });
  });

  it("splits a fill that turns a long into a short", () => {
    const { trades } = tradesFromFills([fill("buy", 1, 100), fill("sell", 3, 110, { fee: 3 }), fill("buy", 2, 105)]);
    expect(trades.map((t) => [t.side, t.size, t.net])).toEqual([
      ["long", 1, 9],
      ["short", 2, 8],
    ]);
  });

  it("does not trip over 0.1 + 0.2", () => {
    const { trades, stillOpen } = tradesFromFills([fill("buy", 0.1, 100), fill("buy", 0.2, 100), fill("sell", 0.3, 101)]);
    expect(trades).toHaveLength(1);
    expect(stillOpen).toBe(0);
  });

  it("keeps symbols apart and leaves open positions out", () => {
    const { trades, stillOpen } = tradesFromFills([fill("buy", 1, 100), fill("sell", 1, 3000, { symbol: "ETHUSDT" }), fill("sell", 1, 90)]);
    expect(trades.map((t) => t.symbol)).toEqual(["BTCUSDT"]);
    expect(stillOpen).toBe(1);
  });

  it("trusts the exchange when it reports a realized profit", () => {
    const { trades } = tradesFromFills([fill("buy", 1, 100, { fee: 1, realized: 0 }), fill("sell", 1, 110, { fee: 1, realized: 9.5 })]);
    expect(trades[0]!.net).toBeCloseTo(7.5);
  });

  it("sorts fills that arrive newest first", () => {
    const fills = [fill("buy", 1, 100), fill("sell", 1, 105)];
    expect(tradesFromFills(fills.reverse()).trades[0]).toMatchObject({ side: "long", net: 5 });
  });

  it("does not turn everything around when the file begins in the middle of a position", () => {
    // the first one closes a long from before, the exchange booked a profit for it
    const fills = [fill("sell", 1, 110, { realized: 10 }), fill("buy", 1, 100, { realized: 0 }), fill("sell", 1, 104, { realized: 4 })];
    const { trades, openedBefore } = tradesFromFills(fills);
    expect(openedBefore).toBe(1);
    expect(trades.map((t) => [t.side, t.net])).toEqual([["long", 4]]);
  });

  it("cannot sell on the spot market what has not been bought", () => {
    const { trades, openedBefore } = tradesFromFills([fill("sell", 1, 110), fill("buy", 1, 100), fill("sell", 0.9995, 104)], { spot: true });
    expect(openedBefore).toBe(1);
    expect(trades).toHaveLength(1);
    expect(trades[0]).toMatchObject({ side: "long", entry: 100, exit: 104 });
  });

  it("keeps the order of the file for fills of the same second", () => {
    const time = new Date(Date.UTC(2026, 0, 6));
    const newestFirst = [fill("sell", 1, 105, { time: new Date(+time + 5000) }), fill("sell", 1, 110, { time }), fill("buy", 2, 100, { time })];
    expect(tradesFromFills(newestFirst).trades).toMatchObject([{ side: "long", net: 15 }]);
  });
});
