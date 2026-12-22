import { describe, expect, it } from "vitest";
import { parseCsv, parseNumber, parseTime } from "../src/import/csv.ts";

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
    ["", null],
    ["-", null],
    ["n/a", null],
  ])("reads %j as %j", (raw, expected) => expect(parseNumber(raw)).toBe(expected));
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
  ])("reads %j", (raw, expected) => expect(parseTime(raw)?.toISOString()).toBe(expected));

  it("does not guess", () => expect(parseTime("yesterday")).toBeNull());
});
