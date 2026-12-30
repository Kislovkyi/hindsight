/**
 * How often is somebody accused of a habit who has none?
 *
 *   npm run simulate              1,000 traders of each kind with 300 trades
 *   npm run simulate -- 200       200 of each, faster
 */
import { findHabits } from "../src/analysis/habits.ts";
import { judge, score, totalsOf } from "../src/analysis/luck.ts";
import { belongsTo, dayOf, type Selection } from "../src/analysis/selection.ts";
import type { Trade } from "../src/trade.ts";
import { KINDS, trader } from "./traders.ts";

const count = Number(process.argv[2] ?? 1000);
const rounds = 500;
const accuses = (trades: Trade[], seed: number, selection: Selection = {}) => {
  const within = belongsTo(selection);
  const results = trades.filter(within).map((t) => t.net);
  return judge(results, findHabits(trades, { within }), { rounds, seed }).habits.some((h) => h.chance < 0.05);
};
const row = (...cells: string[]) => cells[0]!.padEnd(40) + cells.slice(1).map((c) => c.padStart(16)).join("");

console.log(`${count} traders of each kind, 300 trades each. How many are accused of something?`);
console.log("The last column is for those who look at every quarter of their history as well.\n");
console.log(row("", "slice by slice", "hindsight", "every quarter"));
for (const kind of Object.values(KINDS)) {
  let naive = 0;
  let accused = 0;
  let accusedSomewhere = 0;
  for (let seed = 1; seed <= count; seed++) {
    const trades = trader(kind, seed);
    const results = trades.map((t) => t.net);
    const habits = findHabits(trades);
    const totals = totalsOf(results);
    // what a journal does that tests every slice on its own at the usual 5%
    if (habits.some((h) => Math.abs(score(results, h.members, totals)) > 1.968)) naive++;
    const whole = accuses(trades, seed);
    if (whole) accused++;
    // somebody who is not content with the answer looks at every quarter of the history as well
    const starts = [0, 1, 2, 3].map((quarter) => dayOf(trades[(quarter * trades.length) / 4]!.openedAt));
    if (whole || starts.some((from, i) => accuses(trades, seed, { from, to: starts[i + 1] && dayBefore(starts[i + 1]!) }))) accusedSomewhere++;
  }
  const percent = (n: number) => `${((100 * n) / count).toFixed(1)}%`;
  console.log(row(kind.name, percent(naive), percent(accused), percent(accusedSomewhere)));
}

function dayBefore(day: string): string {
  return dayOf(new Date(Date.parse(day) - 86_400_000));
}
