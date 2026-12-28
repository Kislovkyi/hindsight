import type { Trade } from "../trade.ts";
import { dayOf } from "./selection.ts";

/** A slice of the history that could be a habit, e.g. "trades on a Friday". */
export type Habit = {
  id: string;
  /** Continues the sentence "Trades …". */
  label: string;
  group: "time" | "behaviour" | "market";
  /** Indexes into the list of trades, or of those that were selected. */
  members: number[];
};

/** Fewer trades than this say more about luck than about habits. */
export const FEWEST = 30;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

const HOLDING = [
  { label: "held for less than a minute", from: 0, to: MINUTE },
  { label: "held for 1 to 5 minutes", from: MINUTE, to: 5 * MINUTE },
  { label: "held for 5 to 30 minutes", from: 5 * MINUTE, to: 30 * MINUTE },
  { label: "held for 30 minutes to 4 hours", from: 30 * MINUTE, to: 4 * HOUR },
  { label: "held for 4 to 24 hours", from: 4 * HOUR, to: 24 * HOUR },
  { label: "held for longer than a day", from: 24 * HOUR, to: Infinity },
];

const NTH = [
  { label: "that were among the first three of the day", from: 1, to: 3 },
  { label: "that were the 4th to 6th of the day", from: 4, to: 6 },
  { label: "that were the 7th of the day or later", from: 7, to: Infinity },
];

type Options = { smallest?: number; largestShare?: number; within?: (trade: Trade) => boolean };

/**
 * Every slice worth asking about. Too small and it says nothing, too large and it is not a
 * habit but the whole history, so both are left out.
 *
 * With `within` only some of the trades are looked at, but always in the light of all of them. The
 * loss before a trade can have been in another coin, and the usual size is known from the months before.
 */
export function findHabits(trades: Trade[], { smallest = 12, largestShare = 0.6, within = () => true }: Options = {}): Habit[] {
  const habits = new Map<string, Habit>();
  const add = (id: string, group: Habit["group"], label: string, index: number) => {
    let habit = habits.get(id);
    if (!habit) habits.set(id, (habit = { id, group, label, members: [] }));
    habit.members.push(index);
  };

  const timed = trades.some((t) => t.openedAt.getTime() !== t.closedAt.getTime());
  const order = trades.map((_, i) => i).sort((a, b) => trades[a]!.openedAt.getTime() - trades[b]!.openedAt.getTime());
  const sizes = usualSizes(trades, order);
  const perDay = new Map<string, number>();
  const selected = new Map<number, number>();
  trades.forEach((trade, i) => within(trade) && selected.set(i, selected.size));

  for (const i of order) {
    const trade = trades[i]!;
    const opened = trade.openedAt;
    const day = dayOf(opened);
    const weekday = opened.getUTCDay();
    const block = Math.floor(opened.getUTCHours() / 3) * 3;
    const nth = (perDay.get(day) ?? 0) + 1;
    perDay.set(day, nth);

    const index = selected.get(i);
    if (index === undefined) continue;

    add(`weekday-${weekday}`, "time", `on a ${WEEKDAYS[weekday]}`, index);
    add(`hours-${block}`, "time", `opened between ${hour(block)} and ${hour(block + 3)}`, index);
    add(`symbol-${trade.symbol}`, "market", `in ${trade.symbol}`, index);
    add(`side-${trade.side}`, "market", `on the ${trade.side} side`, index);

    const position = NTH.find((n) => nth >= n.from && nth <= n.to)!;
    add(`nth-${position.from}`, "behaviour", position.label, index);

    if (timed) {
      const held = trade.closedAt.getTime() - opened.getTime();
      const holding = HOLDING.find((h) => held >= h.from && held < h.to)!;
      add(`held-${holding.from}`, "behaviour", holding.label, index);

      const previous = lastClosedBefore(trades, i);
      if (previous && previous.net < 0 && opened.getTime() - previous.closedAt.getTime() <= 15 * MINUTE) {
        add("after-loss", "behaviour", "opened within 15 minutes after a loss", index);
      }
      if (previous && previous.net > 0 && opened.getTime() - previous.closedAt.getTime() <= 15 * MINUTE) {
        add("after-win", "behaviour", "opened within 15 minutes after a win", index);
      }
    }

    const usual = sizes[i];
    if (usual && value(trade) > 1.8 * usual) add("oversized", "behaviour", "almost twice your usual size or bigger", index);
  }

  return [...habits.values()].filter((h) => h.members.length >= smallest && h.members.length <= largestShare * selected.size);
}

/** Size in money where prices are known, so that BTC and DOGE can be compared. */
export const value = (t: Trade) => t.size * (t.entry || 1);

/** For each trade the median size of the 20 before it in the same symbol, once there are at least five. */
function usualSizes(trades: Trade[], order: number[]): (number | undefined)[] {
  const recent = new Map<string, number[]>();
  const usual: (number | undefined)[] = [];
  for (const i of order) {
    const trade = trades[i]!;
    const before = recent.get(trade.symbol) ?? [];
    usual[i] = before.length >= 5 ? median(before) : undefined;
    recent.set(trade.symbol, [...before, value(trade)].slice(-20));
  }
  return usual;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

/** The trade that was closed most recently when this one was opened. Trades are sorted by close. */
function lastClosedBefore(trades: Trade[], index: number): Trade | undefined {
  const opened = trades[index]!.openedAt.getTime();
  let low = 0;
  let high = trades.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (trades[middle]!.closedAt.getTime() <= opened) low = middle + 1;
    else high = middle;
  }
  const candidate = low - 1;
  return candidate === index ? trades[candidate - 1] : trades[candidate];
}

const hour = (h: number) => `${String(h % 24).padStart(2, "0")}:00`;
