import type { Habit } from "./habits.ts";

export type Judged = Habit & {
  count: number;
  net: number;
  average: number;
  winRate: number;
  /**
   * How often a history without any habits would show a slice this extreme somewhere, 0 to 1.
   * It accounts for having looked at many slices at once.
   */
  chance: number;
};

/**
 * Look at enough slices of a history and some will look terrible by pure luck. To tell the
 * difference, the results are shuffled over the trades many times. That destroys every real
 * pattern but keeps the number of trades, the distribution of results and all the slices. In
 * every shuffled history we note the most extreme slice, and a real one only counts if it beats
 * nearly all of those (Westfall and Young's "maxT" procedure).
 */
export function judge(results: number[], habits: Habit[], { rounds = 2000, seed = 7 } = {}): Judged[] {
  if (!habits.length) return [];
  const totals = totalsOf(results); // shuffling does not change these
  const observed = habits.map((h) => score(results, h.members, totals));
  const beaten = habits.map(() => 0);
  const shuffled = [...results];
  const random = mulberry32(seed);

  for (let round = 0; round < rounds; round++) {
    shuffle(shuffled, random);
    let extreme = 0;
    for (const habit of habits) extreme = Math.max(extreme, Math.abs(score(shuffled, habit.members, totals)));
    observed.forEach((value, i) => {
      if (extreme >= Math.abs(value)) beaten[i]!++;
    });
  }

  return habits.map((habit, i) => {
    const net = sum(results, habit.members);
    const count = habit.members.length;
    return {
      ...habit,
      count,
      net,
      average: net / count,
      winRate: habit.members.filter((m) => results[m]! > 0).length / count,
      chance: (beaten[i]! + 1) / (rounds + 1),
    };
  });
}

type Totals = { sum: number; squares: number };

export function totalsOf(results: number[]): Totals {
  let sum = 0;
  let squares = 0;
  for (const r of results) {
    sum += r;
    squares += r * r;
  }
  return { sum, squares };
}

/**
 * How far the average of a slice is from the average of the rest, in standard errors.
 *
 * Both sides have a variance of their own (Welch). With one variance for all trades, a slice of big
 * positions or of a wild coin looks extreme without being worse, because shuffling mixes its results
 * with the calm ones. `npm run simulate` shows what a difference that makes.
 */
export function score(results: number[], members: number[], totals: Totals): number {
  const n = members.length;
  const rest = results.length - n;
  if (n < 2 || rest < 2) return 0;
  let inside = 0;
  let insideSquares = 0;
  for (const m of members) {
    const r = results[m]!;
    inside += r;
    insideSquares += r * r;
  }
  const a = inside / n;
  const b = (totals.sum - inside) / rest;
  const varianceA = Math.max(0, insideSquares - n * a * a) / (n - 1);
  const varianceB = Math.max(0, totals.squares - insideSquares - rest * b * b) / (rest - 1);
  const error = Math.sqrt(varianceA / n + varianceB / rest);
  return error > 0 ? (a - b) / error : 0;
}

export function mulberry32(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(values: number[], random: () => number) {
  for (let i = values.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [values[i], values[j]] = [values[j]!, values[i]!];
  }
}

const sum = (results: number[], members: number[]) => members.reduce((total, m) => total + results[m]!, 0);
