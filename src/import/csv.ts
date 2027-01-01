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

export type DecimalMark = "." | ",";

/**
 * Whether a file writes 1.5 or 1,5. A single "1,234" can be both, so all numbers are asked: in
 * "0,125", "1.234,50" and "12,5" the comma can only be a decimal mark.
 */
export function decimalMark(cells: Iterable<string>, otherwise: DecimalMark = "."): DecimalMark {
  for (const cell of cells) {
    const s = clean(cell).replace(/e.*/i, "");
    if (/\..*\./.test(s)) return ","; // 1.234.567
    if (/,.*,/.test(s)) return ".";
    if (/^[+-]?(0|[\d.]*\.\d{3}),\d+$/.test(s) || /^[+-]?\d+,(\d{1,2}|\d{4,})$/.test(s)) return ",";
    if (/^[+-]?(0|[\d,]*,\d{3})\.\d+$/.test(s) || /^[+-]?\d+\.(\d{1,2}|\d{4,})$/.test(s)) return ".";
  }
  return otherwise;
}

/** The number in a cell without signs for money, units and spaces, like "-1,234.50" in "-$1,234.50 USD". */
function clean(raw: string): string {
  const s = raw.replace(/[()\s\u00A0\u202F'’$€£¥₽₿]/g, "").replace(/−/g, "-").replace(/^([+-]?)[A-Z]{2,6}(?=[\d.,+-])/, "$1");
  return /^[+-]?[\d.,]+(e[+-]?\d+)?/i.exec(s)?.[0] ?? "";
}

/**
 * Number from a cell. Understands "1 234.50", "1,234.50", "1.234,50", "0.95USDT", "-$5" and "(12.5)".
 * Returns null when there is no number in it.
 */
export function parseNumber(raw: string, mark: DecimalMark = decimalMark([raw])): number | null {
  const s = clean(raw);
  if (!/\d/.test(s)) return null;
  const value = Number(mark === "," ? s.replaceAll(".", "").replace(",", ".") : s.replaceAll(",", ""));
  return Number.isFinite(value) ? (/^\(.*\)$/.test(raw.trim()) ? -value : value) : null;
}

/** The unit glued to a number, e.g. "USDT" in "0.95USDT". */
export function parseUnit(raw: string): string {
  return /[A-Z][A-Z0-9]*$/.exec(raw.trim())?.[0] ?? "";
}

export type DayOrder = "day first" | "month first";

const LOCAL = /^(\d{1,2})([./-])(\d{1,2})\2(\d{4}|\d{2})(?!\d)/;

/**
 * Whether a file writes 31/12/2026 or 12/31/2026. As long as no day is above 12 nobody can know,
 * then am and pm speak for the American way.
 */
export function dayOrder(cells: Iterable<string>): { order: DayOrder; sure: boolean } {
  let american = false;
  let seen = false;
  for (const cell of cells) {
    const date = LOCAL.exec(cell.trim());
    if (!date || isShortIso(date)) continue;
    seen = true;
    if (Number(date[1]) > 12) return { order: "day first", sure: true };
    if (Number(date[3]) > 12) return { order: "month first", sure: true };
    if (date[2] === ".") return { order: "day first", sure: true };
    american ||= /\d\s*[ap]m/i.test(cell);
  }
  return { order: american ? "month first" : "day first", sure: !seen };
}

/** The exchanges like two-digit years in front: "26-12-22 14:03:11". */
const isShortIso = (date: RegExpExecArray) => date[2] === "-" && date[4]!.length === 2;

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Time from a cell, read as UTC unless it carries its own offset. */
export function parseTime(raw: string, order: DayOrder = dayOrder([raw]).order): Date | null {
  const s = raw.trim();
  // seconds, milliseconds or microseconds since 1970
  if (/^\d{10}(\d{3}){0,2}$/.test(s)) return new Date(Number(s.slice(0, 13).padEnd(13, "0")));

  const clock = /(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,](\d+))?)?\s*([ap]m)?\s*(?:([+-])(\d{2}):?(\d{2}))?/i.exec(s);
  let hour = Number(clock?.[1] ?? 0);
  if (clock?.[5]) hour = (hour % 12) + (/pm/i.test(clock[5]) ? 12 : 0);
  const offset = clock?.[6] ? (Number(clock[7]) * 60 + Number(clock[8])) * (clock[6] === "-" ? -1 : 1) : 0;
  const milliseconds = Number((clock?.[4] ?? "").slice(0, 3).padEnd(3, "0"));
  const time = [hour, Number(clock?.[2] ?? 0) - offset, Number(clock?.[3] ?? 0), milliseconds] as const;

  const iso = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?!\d)/.exec(s);
  if (iso) return utc(iso[1]!, Number(iso[2]), Number(iso[3]), time);

  const local = LOCAL.exec(s);
  if (local) {
    const [a, b] = [Number(local[1]), Number(local[3])];
    if (isShortIso(local)) return utc(local[1]!, b, Number(local[4]), time);
    return order === "month first" ? utc(local[4]!, a, b, time) : utc(local[4]!, b, a, time);
  }

  // "Mar 3, 2026" and "3 March 2026"
  const named = /^([a-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})/i.exec(s) ?? /^(\d{1,2})\.? ([a-z]{3})[a-z]*\.? (\d{4})/i.exec(s);
  if (named) {
    const [month, day] = /\d/.test(named[1]!) ? [named[2]!, named[1]!] : [named[1]!, named[2]!];
    return utc(named[3]!, MONTHS.indexOf(month.toLowerCase()) + 1, Number(day), time);
  }
  return null;
}

function utc(year: string, month: number, day: number, [h, min, s, ms]: readonly [number, number, number, number]): Date | null {
  const y = Number(year.length === 2 ? `20${year}` : year);
  const date = new Date(Date.UTC(y, month - 1, day, h, min, s, ms));
  // the 31st of February would quietly become the 3rd of March
  const exists = month >= 1 && month <= 12 && day >= 1 && day <= new Date(Date.UTC(y, month, 0)).getUTCDate();
  return exists && !Number.isNaN(date.getTime()) ? date : null;
}
