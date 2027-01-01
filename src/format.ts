import type { Trade } from "./trade.ts";

export type Amount = (value: number, options?: { sign?: boolean }) => string;

/**
 * Writes the results of these trades. Two digits after the point are right for dollars, but a good trade can
 * bring 0.0042 bitcoins, and then every result would be 0.00.
 */
export function amounts(trades: Trade[]): Amount {
  const typical = trades.reduce((sum, t) => sum + Math.abs(t.net), 0) / trades.length;
  const small = typical > 0 && typical < 0.1 ? Math.min(8, 2 - Math.floor(Math.log10(typical))) : 2;
  return (value, { sign = false } = {}) => {
    const size = Math.abs(value);
    return (sign && value > 0 ? "+" : "") + decimal(value, size >= 100 || size === 0 ? 0 : small);
  };
}

/** A number with exactly this many digits after the point. What rounds to zero has no sign. */
export function decimal(value: number, digits: number): string {
  const text = Math.abs(value).toLocaleString("en", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return value < 0 && /[1-9]/.test(text) ? `−${text}` : text;
}

export const percent = (share: number) => `${Math.round(share * 100)}%`;

export function price(value: number): string {
  if (!value) return "";
  // 0.00001234 with six digits would be 0.000012, and nobody could see why a trade won
  if (value < 0.01) return value.toLocaleString("en", { maximumSignificantDigits: 4 });
  return value.toLocaleString("en", { maximumFractionDigits: value >= 1000 ? 1 : value >= 1 ? 3 : 6 });
}

export const moment = (date: Date) =>
  date.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

export function duration(ms: number): string {
  const minutes = ms / 60_000;
  if (minutes < 1) return `${Math.round(ms / 1000)} s`;
  if (minutes < 60) return `${Math.round(minutes)} min`;
  if (minutes < 48 * 60) return `${(minutes / 60).toFixed(1)} h`;
  return `${Math.round(minutes / 1440)} days`;
}

export const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en")} ${n === 1 ? one : many}`;
