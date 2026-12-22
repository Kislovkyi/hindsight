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
  first: Date;
  last: Date;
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
    first: new Date(Math.min(...trades.map((t) => t.openedAt.getTime()))),
    last: new Date(Math.max(...trades.map((t) => t.closedAt.getTime()))),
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
