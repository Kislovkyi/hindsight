/** Reads CSV the way it comes out of real software: any delimiter, quotes, BOM, blank lines. */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, "");
  const delimiter = guessDelimiter(source);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let i = 0; i < source.length; i++) {
    const char = source[i]!;
    if (quoted) {
      if (char !== '"') cell += char;
      else if (source[i + 1] === '"') cell += source[++i];
      else quoted = false;
    } else if (char === '"') {
      quoted = true;
    } else if (char === delimiter) {
      row.push(cell.trim());
      cell = "";
    } else if (char === "\n") {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = "";
    } else if (char !== "\r") {
      cell += char;
    }
  }
  row.push(cell.trim());
  rows.push(row);
  return rows.filter((r) => r.some((c) => c !== ""));
}

function guessDelimiter(source: string): string {
  const line = source.slice(0, source.indexOf("\n") >>> 0);
  return [",", ";", "\t"].map((d) => ({ d, n: line.split(d).length })).sort((a, b) => b.n - a.n)[0]!.d;
}

/**
 * Number from a cell. Understands "1 234.50", "1,234.50", "1.234,50", "0.95USDT" and "(12.5)".
 * Returns null when there is no number in it.
 */
export function parseNumber(raw: string): number | null {
  const negative = /^\(.*\)$/.test(raw.trim());
  let s = raw.replace(/[()\s\u00A0\u202F']/g, "").replace(/−/g, "-");
  s = /^[+-]?[\d.,]+(e[+-]?\d+)?/i.exec(s)?.[0] ?? "";
  if (!/\d/.test(s)) return null;

  const comma = s.lastIndexOf(",");
  const dot = s.lastIndexOf(".");
  if (comma > dot) {
    // "1.234,50" or "12,5", but "1,234" and "1,234,567" are thousands
    const thousands = dot < 0 && /^[+-]?\d{1,3}(,\d{3})+$/.test(s);
    s = thousands ? s.replaceAll(",", "") : s.replaceAll(".", "").replace(",", ".");
  } else {
    s = s.replaceAll(",", "");
  }

  const value = Number(s);
  return Number.isFinite(value) ? (negative ? -value : value) : null;
}

/** The unit glued to a number, e.g. "USDT" in "0.95USDT". */
export function parseUnit(raw: string): string {
  return /[A-Z][A-Z0-9]*$/.exec(raw.trim())?.[0] ?? "";
}

/**
 * Time from a cell, read as UTC unless it carries its own offset. The day comes first in
 * "31/12/2026" and "31.12.2026", unless the numbers only make sense the American way.
 */
export function parseTime(raw: string): Date | null {
  const s = raw.trim();
  if (/^\d{10}(\d{3})?$/.test(s)) return new Date(Number(s) * (s.length === 10 ? 1000 : 1));

  const zoned = /([zZ]|[+-]\d{2}:?\d{2})$/.exec(s);
  if (zoned && /^\d{4}-\d{2}-\d{2}T/.test(s)) return valid(new Date(s));

  const clock = /(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*([ap]m)?/i.exec(s);
  let hour = Number(clock?.[1] ?? 0);
  if (clock?.[4]) hour = (hour % 12) + (/pm/i.test(clock[4]) ? 12 : 0);
  const time = [hour, Number(clock?.[2] ?? 0), Number(clock?.[3] ?? 0)] as const;

  // the exchanges like two-digit years: "26-12-22 14:03:11"
  const iso = /^(\d{4}|\d{2})[-./](\d{1,2})[-./](\d{1,2})(?!\d)/.exec(s);
  const local = /^(\d{1,2})[-./](\d{1,2})[-./](\d{4})/.exec(s);
  if (local) {
    const [a, b, y] = [Number(local[1]), Number(local[2]), Number(local[3])];
    return b > 12 ? utc(y, a, b, time) : utc(y, b, a, time);
  }
  if (iso) return utc(Number(iso[1]!.length === 2 ? `20${iso[1]}` : iso[1]), Number(iso[2]), Number(iso[3]), time);
  return null;
}

function utc(y: number, m: number, d: number, [h, min, s]: readonly [number, number, number]): Date | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return valid(new Date(Date.UTC(y, m - 1, d, h, min, s)));
}

function valid(date: Date): Date | null {
  return Number.isNaN(date.getTime()) ? null : date;
}
