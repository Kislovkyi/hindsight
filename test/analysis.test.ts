import { describe, expect, it } from "vitest";
import { findHabits } from "../src/analysis/habits.ts";
import { judge, mulberry32 } from "../src/analysis/luck.ts";
import { curve, summarize } from "../src/analysis/summary.ts";
import { sampleTrades } from "../src/sample.ts";
import type { Trade } from "../src/trade.ts";
import { withoutEchoes } from "../src/ui/Review.tsx";

const MINUTE = 60_000;
const START = Date.UTC(2026, 0, 5, 8); // a Monday

const trade = (openedAfter: number, minutes: number, net: number, more: Partial<Trade> = {}): Trade => ({
  symbol: "BTCUSDT",
  side: "long",
  openedAt: new Date(START + openedAfter * MINUTE),
  closedAt: new Date(START + (openedAfter + minutes) * MINUTE),
  size: 1,
  entry: 100,
  exit: 100 + net,
  costs: 0,
  net,
  ...more,
});

const everything = { smallest: 1, largestShare: 1 };
const members = (trades: Trade[], id: string) => findHabits(trades, everything).find((h) => h.id === id)?.members;

describe("findHabits", () => {
  it("finds trades that were opened right after a loss", () => {
    const trades = [trade(0, 10, -5), trade(12, 10, 3), trade(60, 10, -4), trade(100, 10, 2)];
    expect(members(trades, "after-loss")).toEqual([1]);
  });

  it("looks at the last trade that was closed, not at the last one that was opened", () => {
    // the second one is still running when the third is opened
    const trades = [trade(0, 10, 5), trade(12, 5, 3), trade(5, 60, -9)];
    expect(members(trades, "after-loss")).toBeUndefined();
    expect(members(trades, "after-win")).toEqual([1]);
  });

  it("measures size against what is usual for that symbol", () => {
    const usual = Array.from({ length: 8 }, (_, i) => trade(i * 60, 10, 1));
    const trades = [...usual, trade(600, 10, -1, { size: 2.5 }), trade(700, 10, 1, { symbol: "ETHUSDT", size: 40 })];
    expect(members(trades, "oversized")).toEqual([8]);
  });

  it("counts trades per day", () => {
    const trades = [...Array.from({ length: 5 }, (_, i) => trade(i * 60, 10, 1)), trade(24 * 60, 10, 1)];
    expect(members(trades, "nth-1")).toEqual([0, 1, 2, 5]);
    expect(members(trades, "nth-4")).toEqual([3, 4]);
  });

  it("does not talk about holding times that are not known", () => {
    const trades = [trade(0, 0, 1), trade(60, 0, -1)];
    expect(findHabits(trades, everything).some((h) => h.id.startsWith("held"))).toBe(false);
  });
});

describe("judge", () => {
  it("finds both habits that were built into the example, and nothing else that costs money", () => {
    const trades = sampleTrades();
    const convincing = judge(trades.map((t) => t.net), findHabits(trades)).filter((h) => h.net < 0 && h.chance < 0.05);
    expect(withoutEchoes(convincing).main.map((h) => h.id)).toEqual(["after-loss", "hours-21"]);
  });

  it("rarely accuses a trader who has no habits", () => {
    let accused = 0;
    for (let history = 0; history < 200; history++) {
      const random = mulberry32(history + 1);
      const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
      let clock = 0;
      const trades = Array.from({ length: 200 }, () => {
        clock += 20 + random() * 400;
        const one = trade(clock, 5 + random() * 12, normal() * 10, { side: random() < 0.5 ? "long" : "short", size: 1 + random() * 2 });
        clock += 17;
        return one;
      });
      if (judge(trades.map((t) => t.net), findHabits(trades), { rounds: 200, seed: history }).some((h) => h.chance < 0.05)) accused++;
    }
    // 5% are expected. Testing every habit on its own would accuse most of them.
    expect(accused / 200).toBeLessThan(0.09);
  }, 60_000);

  it("gives the same answer every time", () => {
    const trades = sampleTrades();
    const once = judge(trades.map((t) => t.net), findHabits(trades), { rounds: 200 });
    expect(judge(trades.map((t) => t.net), findHabits(trades), { rounds: 200 })).toEqual(once);
  });
});

describe("summary", () => {
  it("adds up", () => {
    const trades = [trade(0, 1, 10, { costs: 1 }), trade(5, 1, -4, { costs: 1 }), trade(9, 1, -8), trade(20, 1, 6)];
    expect(summarize(trades)).toMatchObject({ net: 4, gross: 6, costs: 2, winRate: 0.5, averageWin: 8, averageLoss: -6, drawdown: 12 });
  });

  it("draws the curve without the trades that are left out", () => {
    const trades = [trade(0, 1, 10), trade(5, 1, -4), trade(9, 1, 3)];
    expect(curve(trades).map((p) => p.value)).toEqual([0, 10, 6, 9]);
    expect(curve(trades, (i) => i !== 1).map((p) => p.value)).toEqual([0, 10, 10, 13]);
  });
});
