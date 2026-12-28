import type { Trade } from "../trade.ts";

export type Summary = {
  net: number;
  gross: number;
  costs: number;
  count: number;
  winRate: number;
  averageWin: number;
  averageLoss: number;
  /** Largest fall from a peak of the running result. */
  drawdown: number;
};

export function summarize(trades: Trade[]): Summary {
  const wins = trades.filter((t) => t.net > 0);
  const losses = trades.filter((t) => t.net < 0);
  const net = total(trades.map((t) => t.net));
  const costs = total(trades.map((t) => t.costs));
  return {
    net,
    costs,
    gross: net + costs,
    count: trades.length,
    winRate: trades.length ? wins.length / trades.length : 0,
    averageWin: wins.length ? total(wins.map((t) => t.net)) / wins.length : 0,
    averageLoss: losses.length ? total(losses.map((t) => t.net)) / losses.length : 0,
    drawdown: drawdown(trades),
  };
}

export type Point = { time: number; value: number };

/** Running result over time. With a filter, trades that are left out keep the line flat. */
export function curve(trades: Trade[], keep: (index: number) => boolean = () => true): Point[] {
  let value = 0;
  const points: Point[] = trades.length ? [{ time: trades[0]!.closedAt.getTime(), value: 0 }] : [];
  trades.forEach((trade, i) => {
    if (keep(i)) value += trade.net;
    points.push({ time: trade.closedAt.getTime(), value });
  });
  return points;
}

/** Lowest and highest value. Math.min(...values) would put every value on the stack, which is full at about 125,000. */
export function extent(points: Point[]): { low: number; high: number } {
  let low = Infinity;
  let high = -Infinity;
  for (const { value } of points) {
    if (value < low) low = value;
    if (value > high) high = value;
  }
  return { low, high };
}

/**
 * The points that are needed to draw a line. In a column of pixels nobody can tell a thousand points from
 * four of them: the first, the lowest, the highest and the last.
 *
 * It is always four, even if they are the same. Two lines over the same trades then have the same number of
 * points, and one can turn into the other without a jump.
 */
export function thin(points: Point[], columnOf: (time: number) => number): Point[] {
  const kept: Point[] = [];
  for (let first = 0; first < points.length; ) {
    const column = columnOf(points[first]!.time);
    let lowest = first;
    let highest = first;
    let last = first;
    for (; last + 1 < points.length && columnOf(points[last + 1]!.time) === column; last++) {
      if (points[last + 1]!.value < points[lowest]!.value) lowest = last + 1;
      if (points[last + 1]!.value > points[highest]!.value) highest = last + 1;
    }
    kept.push(points[first]!, points[Math.min(lowest, highest)]!, points[Math.max(lowest, highest)]!, points[last]!);
    first = last + 1;
  }
  return kept;
}

function drawdown(trades: Trade[]): number {
  let value = 0;
  let peak = 0;
  let worst = 0;
  for (const trade of trades) {
    value += trade.net;
    peak = Math.max(peak, value);
    worst = Math.max(worst, peak - value);
  }
  return worst;
}

const total = (values: number[]) => values.reduce((a, b) => a + b, 0);
