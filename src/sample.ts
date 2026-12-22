import { mulberry32 } from "./analysis/luck.ts";
import type { Trade } from "./trade.ts";

const MARKETS = [
  { symbol: "BTCUSDT", price: 91_000, weight: 5, move: 0.0045 },
  { symbol: "ETHUSDT", price: 3_300, weight: 4, move: 0.006 },
  { symbol: "SOLUSDT", price: 185, weight: 3, move: 0.008 },
  { symbol: "DOGEUSDT", price: 0.31, weight: 2, move: 0.011 },
];

/**
 * An invented trader for the demo: half a year of futures trades with a small edge and two bad
 * habits. After a loss he often jumps straight back in with a bigger position, and he does not
 * know when to go to bed.
 */
export function sampleTrades(): Trade[] {
  const random = mulberry32(20);
  const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  const trades: Trade[] = [];
  const start = Date.UTC(2026, 4, 4);

  for (let day = 0; day < 182; day++) {
    const weekend = [0, 6].includes(new Date(start + day * 86_400_000).getUTCDay());
    if (random() < (weekend ? 0.75 : 0.22)) continue;

    let clock = start + day * 86_400_000 + (8 + random() * 4) * 3_600_000;
    const bedtime = start + day * 86_400_000 + (random() < 0.5 ? 23.9 : 20) * 3_600_000;
    let revenge: boolean = false;

    while (clock < bedtime) {
      const late = new Date(clock).getUTCHours() >= 21;
      const market = pick(MARKETS, random);
      const drift = 1 + 0.12 * Math.sin((day + market.price) / 23);
      const entry = market.price * drift * (1 + normal() * 0.004);
      const side = random() < 0.58 ? "long" : "short";
      const usual = 1_800 * (0.8 + random() * 0.4);
      const notional = revenge ? usual * (1.9 + random()) : usual;

      const edge: number = revenge ? -0.5 : late ? -0.55 : 0.34;
      const move = (normal() + edge) * market.move * (side === "long" ? 1 : -1);
      const exit = entry * (1 + move);
      const size = notional / entry;
      const held = Math.exp(Math.log(18) + normal() * 1.1) * 60_000 * (revenge ? 0.4 : 1);
      const costs = size * (entry + exit) * 0.0004;
      const net: number = (exit - entry) * size * (side === "long" ? 1 : -1) - costs;

      trades.push({ symbol: market.symbol, side, openedAt: new Date(clock), closedAt: new Date(clock + held), size, entry, exit, costs, net });

      revenge = net < 0 && random() < 0.32;
      clock += held + (revenge ? 2 + random() * 9 : 25 + random() * 220) * 60_000;
    }
  }
  return trades.sort((a, b) => a.closedAt.getTime() - b.closedAt.getTime());
}

function pick<T extends { weight: number }>(items: T[], random: () => number): T {
  let r = random() * items.reduce((sum, i) => sum + i.weight, 0);
  return items.find((i) => (r -= i.weight) < 0) ?? items[0]!;
}
