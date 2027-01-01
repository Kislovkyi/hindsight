import { describe, expect, it } from "vitest";
import { currencyOf, pools } from "../src/analysis/currency.ts";
import { belongsTo } from "../src/analysis/selection.ts";
import { summarize } from "../src/analysis/summary.ts";
import { amounts, decimal, price } from "../src/format.ts";
import { readText } from "../src/import/file.ts";
import type { Trade } from "../src/trade.ts";
import { niceTicks } from "../src/ui/Curve.tsx";
import { scaleFor } from "../src/ui/HourMap.tsx";

const trade = (net: number, currency?: string, symbol = "X"): Trade => ({
  symbol, side: "long", openedAt: new Date(0), closedAt: new Date(1), size: 1, entry: 1, exit: 1, costs: 0, net, currency,
});

describe("results in several currencies", () => {
  it("does not add up dollars, euros and bitcoins", () => {
    const result = readText(`Date(UTC),Pair,Side,Price,Executed,Amount,Fee
2026-02-03 10:00:00,BTCUSDT,BUY,90000,0.1BTC,9000USDT,0USDT
2026-02-03 11:00:00,BTCUSDT,SELL,91000,0.1BTC,9100USDT,0USDT
2026-02-03 12:00:00,ETHBTC,BUY,0.04,10ETH,0.4BTC,0BTC
2026-02-03 13:00:00,ETHBTC,SELL,0.039,10ETH,0.39BTC,0BTC
2026-02-03 14:00:00,ETHUSDC,BUY,3000,1ETH,3000USDC,0USDC
2026-02-03 15:00:00,ETHUSDC,SELL,3050,1ETH,3050USDC,0USDC
2026-02-03 16:00:00,BTCEUR,BUY,80000,0.1BTC,8000EUR,0EUR
2026-02-03 17:00:00,BTCEUR,SELL,81000,0.1BTC,8100EUR,0EUR`);
    if (result.kind !== "ready") throw new Error(result.kind);
    const { trades } = result;

    expect(pools(trades)).toEqual([["USD", 2], ["BTC", 1], ["EUR", 1]]);
    const netOf = (pool: string) => summarize(trades.filter(belongsTo({ pool }))).net;
    expect(netOf("USD")).toBeCloseTo(150);
    expect(netOf("BTC")).toBeCloseTo(-0.01);
    expect(netOf("EUR")).toBeCloseTo(100);
  });

  it("puts trades together whose currency nobody knows", () => {
    expect(pools([trade(1), trade(2), trade(3, "BTC")])).toEqual([["", 2], ["BTC", 1]]);
    expect([trade(1), trade(3, "BTC")].filter(belongsTo({ pool: "" }))).toHaveLength(1);
  });

  it("names the unit of a sum", () => {
    expect(currencyOf([trade(1, "EUR"), trade(2, "EUR")])).toBe("EUR");
    expect(currencyOf([trade(1, "USDT"), trade(2, "USDC")])).toBe("dollars");
    expect(currencyOf([trade(1, undefined, "SOLUSDT"), trade(2, undefined, "BTCUSDT")])).toBe("USDT");
    expect(currencyOf([trade(1, undefined, "EURUSD")])).toBe("");
    expect(currencyOf([])).toBe("");
  });
});

describe("amounts", () => {
  it("writes dollars with two digits and large ones without", () => {
    const amount = amounts([trade(12), trade(-700)]);
    expect([0.05, -12.345, 1234.5, 0, -0.001].map((v) => amount(v))).toEqual(["0.05", "−12.35", "1,235", "0", "0.00"]);
    expect(amount(3, { sign: true })).toBe("+3.00");
  });

  it("shows more digits when the results are tiny", () => {
    const amount = amounts([trade(0.0042), trade(-0.0031)]);
    expect([0.00423, -0.5312, -0.000001].map((v) => amount(v))).toEqual(["0.00423", "−0.53120", "0.00000"]);
    expect(amounts([trade(1e-12)])(1e-12)).toBe("0.00000000");
  });

  it("does not stumble over nothing", () => expect(amounts([])(0)).toBe("0"));
});

describe("price", () => {
  it.each([
    [91_234.56, "91,234.6"],
    [185.1234, "185.123"],
    [0.3123456, "0.312346"],
    [0.0384611, "0.038461"],
    [0.00001234567, "0.00001235"],
  ])("writes %d as %s", (value, text) => expect(price(value)).toBe(text));
});

describe("scaleFor", () => {
  it.each([
    [712, "712", ""],
    [12.3, "12", ""],
    [0.71, "0.71", ""],
    [0.00071, "0.71", "thousandths"],
    [0.0000123, "12", "millionths"],
  ])("writes %d as %s %s", (most, text, part) => {
    const scale = scaleFor(most);
    expect([decimal(most * scale.scale, scale.digits), scale.part]).toEqual([text, part]);
  });
});

describe("niceTicks", () => {
  it.each([
    [-1000, 1500],
    [0, 9],
    [-3, 9.5],
    [-0.0123, 0.0004],
    [-0.11, 0.02],
    [0, 0],
  ])("writes every step between %d and %d as what it is", (low, high) => {
    const { ticks, digits } = niceTicks(low, high);
    for (const tick of ticks) expect(Number(decimal(tick, digits).replace("−", "-").replaceAll(",", ""))).toBeCloseTo(tick, 10);
    expect(ticks.length).toBeLessThan(9);
  });
});
