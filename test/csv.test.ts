import { describe, expect, it } from "vitest";
import { dayOrder, decimalMark, parseCsv, parseNumber, parseTime } from "../src/import/csv.ts";

describe("parseCsv", () => {
  it("reads quotes, doubled quotes and delimiters inside of cells", () => {
    expect(parseCsv('a,b\n"1,5","say ""hi"""\n')).toEqual([["a", "b"], ["1,5", 'say "hi"']]);
  });

  it("finds out the delimiter and ignores a byte order mark and blank lines", () => {
    expect(parseCsv("\uFEFFa;b\r\n\r\n1,5;2\r\n")).toEqual([["a", "b"], ["1,5", "2"]]);
    expect(parseCsv("a\tb\n1\t2")).toEqual([["a", "b"], ["1", "2"]]);
  });
});

describe("parseNumber", () => {
  it.each([
    ["1234.5", 1234.5],
    ["1,234.50", 1234.5],
    ["1.234,50", 1234.5],
    ["1 234.50", 1234.5],
    ["0,5", 0.5],
    ["-12", -12],
    ["(12.30)", -12.3],
    ["0.95USDT", 0.95],
    ["0,125", 0.125],
    ["1.234.567", 1234567],
    ["1,234,567", 1234567],
    ["1,5e-5", 0.000015],
    ["-$1,234.50", -1234.5],
    ["USDT 5", 5],
    ["", null],
    ["-", null],
    ["n/a", null],
  ])("reads %j as %j", (raw, expected) => expect(parseNumber(raw)).toBe(expected));

  it("asks the whole column when one cell can be read in two ways", () => {
    expect(decimalMark(["1,234", "12,5"])).toBe(",");
    expect(decimalMark(["1,234", "12.5"])).toBe(".");
    expect(parseNumber("1,234", ",")).toBe(1.234);
  });
});

describe("parseTime", () => {
  it.each([
    ["2026-03-01 09:30:15", "2026-03-01T09:30:15.000Z"],
    ["2026.03.01 09:30:15", "2026-03-01T09:30:15.000Z"],
    ["2026-03-01T09:30:15Z", "2026-03-01T09:30:15.000Z"],
    ["2026-03-01T09:30:15+02:00", "2026-03-01T07:30:15.000Z"],
    ["26-03-01 09:30:15", "2026-03-01T09:30:15.000Z"],
    ["01.03.2026 09:30", "2026-03-01T09:30:00.000Z"],
    ["1772357415000", "2026-03-01T09:30:15.000Z"],
    ["1772357415", "2026-03-01T09:30:15.000Z"],
    ["1772357415000000", "2026-03-01T09:30:15.000Z"],
    ["2026-03-01 09:30:15+08:00", "2026-03-01T01:30:15.000Z"],
    ["2026-03-01 09:30:15.1234", "2026-03-01T09:30:15.123Z"],
    ["2026-03-01 09:30:15.5+02:00", "2026-03-01T07:30:15.500Z"],
    ["15.03.26 09:30", "2026-03-15T09:30:00.000Z"],
    ["Mar 3, 2026 9:30 PM", "2026-03-03T21:30:00.000Z"],
  ])("reads %j", (raw, expected) => expect(parseTime(raw)?.toISOString()).toBe(expected));

  it("does not guess", () => expect(parseTime("yesterday")).toBeNull());
  it("knows which days exist", () => expect(parseTime("2026-02-31")).toBeNull());

  it("asks the whole column which number is the day", () => {
    expect(dayOrder(["03/04/2026", "03/14/2026"])).toEqual({ order: "month first", sure: true });
    expect(dayOrder(["03/04/2026", "14/04/2026"])).toEqual({ order: "day first", sure: true });
    expect(dayOrder(["03/04/2026"])).toEqual({ order: "day first", sure: false });
    expect(dayOrder(["3/4/2026 1:30 PM"])).toEqual({ order: "month first", sure: false });
    expect(parseTime("03/04/2026", "month first")?.toISOString()).toBe("2026-03-04T00:00:00.000Z");
  });
});
