import { describe, expect, it } from "vitest";
import { readText } from "../src/import/file.ts";
import { readablePair } from "../src/import/kraken.ts";

// All numbers here are invented. Only the shape is that of the real export.
const HEADER = '"txid","ordertxid","pair","time","type","ordertype","price","cost","fee","vol","margin","misc","ledgers"';

type Row = { pair?: string; time: string; type: "buy" | "sell"; price: number; vol: number; fee?: number; margin?: number; misc?: string };

const line = ({ pair = "XXBTZEUR", time, type, price, vol, fee = 0, margin = 0, misc = "" }: Row, i: number) =>
  [`T${i}`, `O${i}`, pair, time, type, "limit", price.toFixed(5), (price * vol).toFixed(5), fee.toFixed(5), vol.toFixed(8), margin.toFixed(5), misc, `L${i}`]
    .map((cell) => `"${cell}"`)
    .join(",");

const read = (text: string) => {
  const result = readText(text);
  if (result.kind !== "ready") throw new Error(result.kind);
  return result;
};
const file = (...rows: Row[]) => read([HEADER, ...rows.map(line)].join("\n"));

describe("trades from Kraken", () => {
  it("reads spot trades in euros", () => {
    const { trades, notes } = file(
      { time: "2026-03-02 09:00:00.1234", type: "buy", price: 50_000, vol: 0.1, fee: 20 },
      { time: "2026-03-02 15:30:00.5678", type: "sell", price: 51_000, vol: 0.1, fee: 20.4 },
    );
    expect(trades).toHaveLength(1);
    expect(trades[0]).toMatchObject({ symbol: "BTCEUR", side: "long", size: 0.1, entry: 50_000, exit: 51_000 });
    expect(trades[0]!.net).toBeCloseTo(100 - 40.4);
    expect(trades[0]!.openedAt.toISOString()).toBe("2026-03-02T09:00:00.123Z");
    expect(notes).toEqual([]);
  });

  it("does not take coins that were bought before the file begins for a short", () => {
    const { trades, notes } = file(
      { time: "2026-03-01 09:00:00", type: "sell", price: 52_000, vol: 0.1 },
      { time: "2026-03-02 09:00:00", type: "buy", price: 50_000, vol: 0.1 },
      { time: "2026-03-02 10:00:00", type: "sell", price: 51_000, vol: 0.1 },
    );
    expect(trades.map((t) => [t.side, t.net])).toEqual([["long", 100]]);
    expect(notes).toEqual(["1 fill closes a position from before this file begins and cannot be counted."]);
  });

  it("keeps a margin position apart from coins in the same pair", () => {
    const { trades, notes } = file(
      { time: "2026-03-02 09:00:00", type: "buy", price: 50_000, vol: 1 },
      { time: "2026-03-02 10:00:00", type: "sell", price: 51_000, vol: 1, margin: 10_200 },
      { time: "2026-03-02 11:00:00", type: "buy", price: 50_500, vol: 1, margin: 10_100, misc: "initiated,closing" },
      { time: "2026-03-02 12:00:00", type: "sell", price: 50_200, vol: 1 },
    );
    expect(trades.map((t) => [t.side, t.net])).toEqual([
      ["short", 500],
      ["long", 200],
    ]);
    expect(notes.join(" ")).toMatch(/margin positions open is not counted/);
  });

  it("knows a fill that closes a margin position from before the file begins", () => {
    const { trades, notes } = file(
      { time: "2026-03-01 09:00:00", type: "buy", price: 48_000, vol: 1, margin: 9_600, misc: "closing" },
      { time: "2026-03-02 10:00:00", type: "sell", price: 51_000, vol: 1, margin: 10_200 },
      { time: "2026-03-02 11:00:00", type: "buy", price: 50_500, vol: 1, margin: 10_100, misc: "closing" },
    );
    expect(trades.map((t) => [t.side, t.net])).toEqual([["short", 500]]);
    expect(notes[0]).toBe("1 fill closes a position from before this file begins and cannot be counted.");
  });

  it("sees that everything was sold when Kraken took its fee in coins", () => {
    // 0.4% of 1 BTC was taken as a fee, but the file has it in euros
    const { trades, notes } = file(
      { time: "2026-03-02 09:00:00", type: "buy", price: 50_000, vol: 1, fee: 200 },
      { time: "2026-03-02 10:00:00", type: "sell", price: 51_000, vol: 0.996, fee: 203.18 },
      { time: "2026-03-03 09:00:00", type: "buy", price: 40_000, vol: 1, fee: 160 },
      { time: "2026-03-03 10:00:00", type: "sell", price: 39_000, vol: 0.996, fee: 155.38 },
    );
    // what came back minus what was paid
    expect(trades.map((t) => t.net.toFixed(2))).toEqual([(0.996 * 51_000 - 203.18 - 50_000).toFixed(2), (0.996 * 39_000 - 155.38 - 40_000).toFixed(2)]);
    expect(notes).toEqual([]);
  });

  it("keeps a position open as long as more is left than fees can explain", () => {
    const inAndOut = Array.from({ length: 40 }, (_, i): Row => ({
      time: `2026-03-02 10:${String(i).padStart(2, "0")}:00`, type: i % 2 ? "buy" : "sell", price: 50_000, vol: 0.95, fee: 190,
    }));
    const { trades } = file(
      { time: "2026-03-02 09:00:00", type: "buy", price: 50_000, vol: 1, fee: 200 },
      ...inAndOut,
      { time: "2026-03-02 11:00:00", type: "sell", price: 50_000, vol: 1, fee: 200 },
    );
    expect(trades).toHaveLength(1);
  });

  it("puts fills of the same second in the right order", () => {
    const { trades } = file(
      { time: "2026-03-02 09:00:00.9000", type: "sell", price: 51_000, vol: 1, margin: 10_000 },
      { time: "2026-03-02 09:00:00.1000", type: "buy", price: 50_000, vol: 1, margin: 10_000 },
      { time: "2026-03-02 09:00:01.0000", type: "sell", price: 49_000, vol: 0, margin: 0 },
    );
    expect(trades).toMatchObject([{ side: "long", net: 1_000 }]);
  });

  it("does not need the columns that somebody has left out", () => {
    const { trades, notes } = read(
      "ordertxid,pair,time,type,price,vol\nO1,ETH/USD,2026-03-02 09:00:00,buy,2000.0,1.5\nO2,ETH/USD,2026-03-02 10:00:00,sell,2100.0,1.5",
    );
    expect(trades).toMatchObject([{ symbol: "ETHUSD", side: "long", costs: 0, net: 150 }]);
    expect(notes).toEqual(["The file does not say which trades were on margin, so all of them were read as spot trades."]);
  });

  it("asks for the trades when it gets the ledger", () => {
    const result = readText('"txid","refid","time","type","subtype","aclass","asset","amount","fee","balance"\n"L1","T1","2026-03-02 09:00:00","trade","","currency","ZEUR","-5000.0","20.0","0.0"');
    expect(result).toMatchObject({ kind: "failed", reason: expect.stringContaining("Export the trades instead") });
  });

  it("says why there is nothing to show", () => {
    const result = readText([HEADER, line({ time: "2026-03-02 09:00:00", type: "buy", price: 50_000, vol: 1 }, 0)].join("\n"));
    expect(result).toEqual({ kind: "failed", reason: "No closed trades found in this file. 1 position is still open and not counted." });
  });
});

describe("readablePair", () => {
  it.each([
    ["XXBTZUSD", "BTCUSD"],
    ["XBT/USD", "BTCUSD"],
    ["BTC/USD", "BTCUSD"],
    ["XBTUSDT", "BTCUSDT"],
    ["XETHXXBT", "ETHBTC"],
    ["ETHXBT", "ETHBTC"],
    ["XXDGZEUR", "DOGEEUR"],
    ["XDGEUR", "DOGEEUR"],
    ["ZEURZUSD", "EURUSD"],
    ["USDTZUSD", "USDTUSD"],
    ["XTZEUR", "XTZEUR"],
    ["XTZXBT", "XTZBTC"],
    ["XXRPZEUR", "XRPEUR"],
    ["XRPRLUSD", "XRPRLUSD"],
    ["CHZUSD", "CHZUSD"],
    ["AAPLx/USD", "AAPLxUSD"],
    ["SOMETHING", "SOMETHING"],
  ])("reads %s as %s", (pair, readable) => expect(readablePair(pair).join("")).toBe(readable));
});
