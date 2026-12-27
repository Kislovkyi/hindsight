import { mulberry32 } from "../src/analysis/luck.ts";
import type { Trade } from "../src/trade.ts";

const MINUTE = 60_000;
const START = Date.UTC(2026, 0, 5, 8);
const COINS = [
  { symbol: "BTCUSDT", share: 5 / 14, swing: 4.5 },
  { symbol: "ETHUSDT", share: 4 / 14, swing: 6 },
  { symbol: "SOLUSDT", share: 3 / 14, swing: 8 },
  { symbol: "DOGEUSDT", share: 2 / 14, swing: 11 },
];

type Draw = { random: () => number; normal: () => number; /** How far through the history, 0 to 1. */ progress: number };
type Kind = { name: string; trade: (draw: Draw) => { net: number; size?: number; symbol?: string; minutes?: number } };

/** People who trade in different ways, and none of whose choices makes any difference to the result. */
export const KINDS = {
  alike: { name: "every trade alike", trade: ({ normal }) => ({ net: normal() * 10 }) },
  coins: {
    name: "four coins, one of them wild",
    trade: ({ random, normal }) => {
      let r = random();
      const coin = COINS.find((c) => (r -= c.share) < 0) ?? COINS[0]!;
      return { symbol: coin.symbol, net: normal() * coin.swing };
    },
  },
  big: {
    name: "every tenth trade three times as big",
    trade: ({ random, normal }) => {
      const size = random() < 0.1 ? 3 : 1;
      return { size, net: normal() * 10 * size };
    },
  },
  patient: {
    name: "minutes to days, longer moves further",
    trade: ({ normal }) => {
      const minutes = Math.exp(Math.log(18) + normal() * 1.3);
      return { minutes, net: normal() * 10 * Math.sqrt(minutes / 18) };
    },
  },
  growing: {
    name: "an account that grows fivefold",
    trade: ({ normal, progress }) => {
      const size = 1 + 4 * progress;
      return { size, net: normal() * 10 * size };
    },
  },
  stops: { name: "always the same stop and target", trade: ({ random }) => ({ net: random() < 0.35 ? 20 : -10 }) },
} satisfies Record<string, Kind>;

export function trader(kind: Kind, seed: number, count = 300): Trade[] {
  const random = mulberry32(1_000_003 * seed);
  const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  let clock = START;
  return Array.from({ length: count }, (_, i) => {
    clock += (20 + random() * 400) * MINUTE;
    const { net, size = 1, symbol = "BTCUSDT", minutes = 5 + random() * 12 } = kind.trade({ random, normal, progress: i / count });
    const openedAt = new Date(clock);
    clock += minutes * MINUTE;
    const side = random() < 0.5 ? "long" : "short";
    return { symbol, side, openedAt, closedAt: new Date(clock), size: size * (1 + random() * 0.4), entry: 100, exit: 100, costs: 0, net };
  });
}
