import { describe, expect, it } from "vitest";
import { readText } from "../src/import/file.ts";
import { splitPair } from "../src/import/pairs.ts";

describe("splitPair", () => {
  it.each([
    ["BTCUSDT", "BTC", "USDT"],
    ["USDCUSDT", "USDC", "USDT"],
    ["BTCFDUSD", "BTC", "FDUSD"],
    ["ETHBTC", "ETH", "BTC"],
    ["WBTCBTC", "WBTC", "BTC"],
    ["SOLBNB", "SOL", "BNB"],
    ["ETH-EUR", "ETH", "EUR"],
    ["SOL/USDC", "SOL", "USDC"],
    ["WUSDT", "W", "USDT"],
    ["EURUSD", "EUR", "USD"],
  ])("splits %s", (pair, base, quote) => expect(splitPair(pair)).toEqual([base, quote]));

  // shares, a future, and funds that hold coins
  it.each(["ABNB", "TSLA", "ES", "GBTC", "FETH", "BTC", "BTCUSD_PERP"])("leaves %s alone", (symbol) => expect(splitPair(symbol)).toEqual([symbol]));
});

it("knows what the result of a trade is paid in", () => {
  const currencies = (text: string) => {
    const result = readText(text);
    if (result.kind !== "ready") throw new Error(result.kind);
    return result.trades.map((t) => t.currency);
  };
  const fills = (symbol: string) => `Date(UTC),Symbol,Side,Price,Quantity,Fee\n2026-02-03 10:00:00,${symbol},BUY,10,1,0\n2026-02-03 11:00:00,${symbol},SELL,11,1,0`;
  expect(currencies(fills("SOLEUR"))).toEqual(["EUR"]);
  expect(currencies(fills("TSLA"))).toEqual([undefined]);
  expect(currencies("ordertxid,pair,time,type,price,vol\nA,XETHXXBT,2026-02-03 10:00:00,buy,0.04,1\nB,XETHXXBT,2026-02-03 11:00:00,sell,0.05,1")).toEqual(["BTC"]);
});
