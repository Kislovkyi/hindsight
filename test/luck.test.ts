import { describe, expect, it } from "vitest";
import { findHabits } from "../src/analysis/habits.ts";
import { CONVINCING, judge, limit, reaching } from "../src/analysis/luck.ts";
import { sampleTrades } from "../src/sample.ts";
import { KINDS, trader } from "../simulation/traders.ts";
import type { Trade } from "../src/trade.ts";

const judgeAll = (trades: Trade[], rounds?: number) => judge(trades.map((t) => t.net), findHabits(trades), { rounds });

describe("limit", () => {
  // the chart and the table must never disagree about a habit
  it.each(Object.keys(KINDS) as (keyof typeof KINDS)[])("separates the same habits as their chance does: %s", (kind) => {
    for (let seed = 0; seed < 20; seed++) {
      const { habits, luck } = judgeAll(trader(KINDS[kind], seed, 120), 199);
      for (const h of habits) expect(h.distance > limit(luck), `${h.label}, seed ${seed}`).toBe(h.chance < CONVINCING);
    }
  });

  it("leaves one history in twenty behind it", () => {
    const { habits, luck } = judgeAll(sampleTrades());

    expect(luck).toHaveLength(2000);
    expect(luck.filter((distance) => distance > limit(luck)).length / 2000).toBeCloseTo(0.05, 2);
    expect(habits.filter((h) => h.distance > limit(luck) && h.net < 0).map((h) => h.id)).toEqual(expect.arrayContaining(["after-loss", "hours-21"]));
  });

  it("knows that a slice can look significant on its own", () => {
    // the example in the README
    const { habits, luck } = judgeAll(sampleTrades());
    const nth = habits.find((h) => h.id === "nth-4")!;

    expect(habits).toHaveLength(27);
    expect(nth.distance).toBeCloseTo(2.6, 1);
    expect(nth.chance).toBeGreaterThan(CONVINCING);
    expect(reaching(luck, 2) / luck.length).toBeGreaterThan(0.6);
  });

  it("lets nobody through when there are too few histories to tell", () => {
    expect(limit([1, 2, 3])).toBe(3);
  });
});

it("counts how many histories get that far", () => {
  expect([0, 2, 2.5, 3, 4].map((distance) => reaching([1, 2, 2, 3], distance))).toEqual([4, 3, 1, 1, 0]);
});
