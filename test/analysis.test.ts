import { describe, expect, it } from "vitest";
import { findHabits } from "../src/analysis/habits.ts";
import { judge } from "../src/analysis/luck.ts";
import { belongsTo, type Selection } from "../src/analysis/selection.ts";
import { curve, summarize } from "../src/analysis/summary.ts";
import { sampleTrades } from "../src/sample.ts";
import { KINDS, trader } from "../simulation/traders.ts";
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

describe("a part of the history", () => {
  const within = (trades: Trade[], selection: Selection, id: string) =>
    findHabits(trades, { ...everything, within: belongsTo(selection) }).find((h) => h.id === id)?.members;

  it("knows about a loss in another symbol", () => {
    const trades = [trade(0, 10, -5), trade(12, 10, 3, { symbol: "ETHUSDT" }), trade(60, 10, 4, { symbol: "ETHUSDT" })];
    expect(within(trades, { symbol: "ETHUSDT" }, "after-loss")).toEqual([0]);
  });

  it("keeps the trades after a loss that a file with only one symbol would hide", () => {
    const trades = sampleTrades();
    const id = "after-loss";
    const symbols = [...new Set(trades.map((t) => t.symbol))];
    const count = (found: (number[] | undefined)[]) => found.reduce((sum, m) => sum + (m?.length ?? 0), 0);

    expect(members(trades, id)).toHaveLength(99);
    expect(count(symbols.map((symbol) => within(trades, { symbol }, id)))).toBe(99);
    expect(count(symbols.map((symbol) => members(trades.filter(belongsTo({ symbol })), id)))).toBe(40);
  });

  it("knows the usual size from the time before", () => {
    const before = Array.from({ length: 8 }, (_, i) => trade(i * 60, 10, 1));
    const trades = [...before, trade(3 * 1440, 10, -1), trade(3 * 1440 + 60, 10, -1, { size: 2.5 })];
    expect(within(trades, { from: "2026-01-08" }, "oversized")).toEqual([1]);
  });

  it("includes both days, and a trade on the day it was opened", () => {
    const late = 16 * 60 - 1; // 23:59 on the first day
    const trades = [trade(0, 10, 1), trade(late, 10, 1), trade(late + 1, 10, 1), trade(late + 1440, 10, 1), trade(late + 1441, 10, 1)];
    const kept = (selection: Selection) => trades.flatMap((t, i) => (belongsTo(selection)(t) ? [i] : []));
    expect(kept({ to: "2026-01-05" })).toEqual([0, 1]);
    expect(kept({ from: "2026-01-06", to: "2026-01-06" })).toEqual([2, 3]);
    expect(kept({ from: "2026-01-07" })).toEqual([4]);
  });

  it("adds up to the whole: every trade has the same habits in its part", () => {
    const trades = sampleTrades();
    const describeAll = (selection: Selection) => {
      const part = trades.filter(belongsTo(selection));
      return findHabits(trades, { ...everything, within: belongsTo(selection) }).flatMap((h) => h.members.map((m) => `${h.id} ${trades.indexOf(part[m]!)}`));
    };
    const parts = [...new Set(trades.map((t) => t.symbol))].flatMap((symbol) => [{ symbol, to: "2026-07-31" }, { symbol, from: "2026-08-01" }]);

    expect(parts).toHaveLength(8);
    expect(parts.flatMap(describeAll).sort()).toEqual(describeAll({}).sort());
  });
});

describe("judge", () => {
  it("finds both habits that were built into the example, and nothing else that costs money", () => {
    const trades = sampleTrades();
    const convincing = judge(trades.map((t) => t.net), findHabits(trades)).habits.filter((h) => h.net < 0 && h.chance < 0.05);
    expect(withoutEchoes(convincing).main.map((h) => h.id)).toEqual(["after-loss", "hours-21"]);
  });

  // npm run simulate does the same with 1,000 traders of every kind
  it.each([KINDS.alike, KINDS.coins, KINDS.big])("rarely accuses a trader who has no habits: $name", (kind) => {
    let accused = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const trades = trader(kind, seed);
      if (judge(trades.map((t) => t.net), findHabits(trades), { rounds: 200, seed }).habits.some((h) => h.chance < 0.05)) accused++;
    }
    expect(accused / 300).toBeLessThan(0.08); // 5% are expected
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
