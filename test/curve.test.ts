import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { extent, summarize, thin, type Point } from "../src/analysis/summary.ts";
import { mulberry32 } from "../src/analysis/luck.ts";
import { Curve } from "../src/ui/Curve.tsx";
import { KINDS, trader } from "../simulation/traders.ts";

/** A bot with 300 trades a day has that many after two years. */
const MANY = 200_000;

function walk(count: number, seed = 1): Point[] {
  const random = mulberry32(seed);
  let value = 0;
  return Array.from({ length: count }, (_, i) => ({ time: i * 1000, value: (value += random() - 0.5) }));
}

const draw = (actual: Point[], without: Point[] | null) => {
  const markup = renderToStaticMarkup(createElement(Curve, { actual, without, money: String }));
  return [...markup.matchAll(/class="line (\w+)" d="([^"]+)"/g)].map(([, line, d]) => ({ line, points: d!.split("L").length }));
};

describe("a history with 200,000 trades", () => {
  it("has a summary", () => {
    expect(summarize(trader(KINDS.alike, 1, MANY)).count).toBe(MANY);
  });

  it("has a curve that is no larger than the screen can show", () => {
    const lines = draw(walk(MANY), walk(MANY, 2));

    expect(lines.map((l) => l.line)).toEqual(["without", "actual"]);
    expect(lines[0]!.points).toBeLessThanOrEqual(4 * 3 * 960);
    // the browser can only turn one line into the other if both have the same number of points
    expect(lines[0]!.points).toBe(lines[1]!.points);
  });
});

describe("thin", () => {
  const column = (time: number) => Math.floor(time / 100_000);

  it("keeps the first, the lowest, the highest and the last point of every column", () => {
    const points = walk(5_000);
    const kept = thin(points, column);

    expect(kept).toHaveLength(4 * 50);
    for (let c = 0; c < 50; c++) {
      const before = points.filter((p) => column(p.time) === c);
      const after = kept.filter((p) => column(p.time) === c);
      expect(extent(after)).toEqual(extent(before));
      expect([after[0], after[3]]).toEqual([before[0], before[before.length - 1]]);
    }
  });

  it("does not go back in time", () => {
    const times = thin(walk(5_000), column).map((p) => p.time);
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });
});

it("draws every trade of a small history", () => {
  expect(draw(walk(650), null)).toEqual([{ line: "actual", points: 650 }]);
});
