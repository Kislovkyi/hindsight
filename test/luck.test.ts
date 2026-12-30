import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { findHabits } from "../src/analysis/habits.ts";
import { CONVINCING, judge, limit, reaching, type Judged } from "../src/analysis/luck.ts";
import { sampleTrades } from "../src/sample.ts";
import { histogram, Luck } from "../src/ui/Luck.tsx";
import { KINDS, trader } from "../simulation/traders.ts";
import type { Trade } from "../src/trade.ts";

const judgeAll = (trades: Trade[], rounds?: number) => judge(trades.map((t) => t.net), findHabits(trades), { rounds });
const habit = (distance: number, label = "on a Friday") => ({ id: label, label, distance }) as Judged;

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

describe("histogram", () => {
  const luck = Array.from({ length: 2000 }, (_, i) => 1 + i / 1000);

  it("has every history in it once", () => {
    const { bars, step } = histogram(luck, [habit(5)], 100);

    expect(bars.reduce((a, b) => a + b)).toBe(2000);
    expect(bars.slice(0, Math.round(1 / step)).every((count) => count === 0)).toBe(true);
  });

  it("is not squeezed by a single history far outside", () => {
    const { bars, end } = histogram([...luck.slice(0, -1), 80], [], 100);

    expect(end).toBeLessThan(3.5);
    expect(bars.reduce((a, b) => a + b)).toBe(2000);
  });

  it("reaches as far as the habits do", () => {
    expect(histogram(luck, [habit(80)], 100).end).toBeGreaterThan(80);
  });
});

describe("the chart", () => {
  const draw = (luck: number[], habits: Judged[]) => renderToStaticMarkup(createElement(Luck, { luck, habits }));

  it("shows which habits are further out than luck", () => {
    const { habits, luck } = judgeAll(sampleTrades());
    const find = (id: string) => habits.find((h) => h.id === id)!;
    const markup = draw(luck, [find("nth-4"), find("after-loss")]);

    expect([...markup.matchAll(/class="(mark[^"]*)"/g)].map((m) => m[1])).toEqual(["mark", "mark doubtful"]);
    expect(markup).toContain(">the 4th to 6th of the day<");
    expect(markup).toContain(">opened within 15 minutes after a loss<");
  });

  it("can be drawn when every trade ended the same", () => {
    const trades = trader(KINDS.alike, 1, 60).map((t) => ({ ...t, net: -1 }));
    const { habits, luck } = judgeAll(trades);

    expect(draw(luck, habits)).not.toContain("NaN");
  });
});
