import type { Trade } from "./trade.ts";

/** Quote currency shared by all symbols, or an empty string if they differ or it is unclear. */
export function currencyOf(trades: Trade[]): string {
  for (const unit of ["USDT", "USDC", "FDUSD", "BUSD"]) {
    if (trades.every((t) => t.symbol.endsWith(unit))) return unit;
  }
  return "";
}

export function amount(value: number, { sign = false } = {}): string {
  const size = Math.abs(value);
  const digits = size >= 100 || size === 0 ? 0 : 2;
  const text = size.toLocaleString("en", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  if (value < 0 && Number(size.toFixed(digits)) > 0) return `−${text}`;
  return sign && value > 0 ? `+${text}` : text;
}

export const percent = (share: number) => `${Math.round(share * 100)}%`;

export function price(value: number): string {
  if (!value) return "";
  return value.toLocaleString("en", { maximumFractionDigits: value >= 1000 ? 1 : value >= 1 ? 3 : 6 });
}

export const day = (date: Date) => date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export const moment = (date: Date) =>
  date.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

export function duration(ms: number): string {
  const minutes = ms / 60_000;
  if (minutes < 1) return `${Math.round(ms / 1000)} s`;
  if (minutes < 60) return `${Math.round(minutes)} min`;
  if (minutes < 48 * 60) return `${(minutes / 60).toFixed(1)} h`;
  return `${Math.round(minutes / 1440)} days`;
}
