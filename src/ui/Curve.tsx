import { useMemo, useState } from "react";
import { extent, thin, type Point } from "../analysis/summary.ts";
import { decimal } from "../format.ts";
import { useWidth } from "./useWidth.ts";

type Props = { actual: Point[]; without: Point[] | null; money: (value: number) => string };

const HEIGHT = 340;
const PAD = { top: 18, right: 8, bottom: 30, left: 58 };
/** Screens show two or three pixels where the page counts one. */
const COLUMNS_PER_PIXEL = 3;

export function Curve({ actual, without, money }: Props) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);

  const from = actual[0]!.time;
  const to = actual[actual.length - 1]!.time;
  const x = (time: number) => PAD.left + ((time - from) / (to - from || 1)) * (width - PAD.left - PAD.right);

  // the mouse moves much more often than the curve changes
  const { ticks, digits, y, lines } = useMemo(() => {
    const [a, b] = [extent(actual), extent(without ?? [])];
    const { ticks, digits } = niceTicks(Math.min(0, a.low, b.low), Math.max(0, a.high, b.high));
    const low = ticks[0]!;
    const high = ticks[ticks.length - 1]!;
    const y = (value: number) => PAD.top + ((high - value) / (high - low || 1)) * (HEIGHT - PAD.top - PAD.bottom);
    const path = (points: Point[]) => {
      const columns = width * COLUMNS_PER_PIXEL;
      const enough = points.length > 4 * columns ? thin(points, (time) => Math.floor(x(time) * COLUMNS_PER_PIXEL)) : points;
      return enough.map((p, i) => `${i ? "L" : "M"}${x(p.time).toFixed(1)} ${y(p.value).toFixed(1)}`).join("");
    };
    return { ticks, digits, y, lines: { actual: path(actual), without: without && path(without) } };
  }, [actual, without, width]);
  const months = useMemo(() => monthStarts(from, to), [from, to]);

  const at = hover === null ? null : nearest(actual, from + ((hover - PAD.left) / (width - PAD.left - PAD.right)) * (to - from));
  const last = actual[actual.length - 1]!;

  return (
    <figure className="curve">
      <figcaption>
        <span className="key actual">What happened</span>
        {without && <span className="key without">Without the ticked habits</span>}
        <span className="reading">
          {at !== null &&
            `${new Date(actual[at]!.time).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })}: ${money(actual[at]!.value)}${without ? `, without ${money(without[at]!.value)}` : ""}`}
        </span>
      </figcaption>
      <div ref={ref}>
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={`Running result from 0 to ${money(last.value)}${without ? `, or ${money(without[without.length - 1]!.value)} without the ticked habits` : ""}`}
          onPointerMove={(e) => setHover(Math.min(width - PAD.right, Math.max(PAD.left, e.nativeEvent.offsetX)))}
          onPointerLeave={() => setHover(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line className={t === 0 ? "zero" : "rule"} x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} />
              <text className="axis" x={PAD.left - 10} y={y(t)} dy="0.32em" textAnchor="end">
                {t === 0 ? "0" : decimal(t, digits)}
              </text>
            </g>
          ))}
          {months.filter((_, i) => i % Math.ceil(months.length / Math.max(2, width / 90)) === 0).map((m) => (
            <text key={m} className="axis" x={x(m)} y={HEIGHT - 8}>
              {new Date(m).toLocaleDateString("en-GB", { month: "short", ...(months.length > 14 && { year: "2-digit" }), timeZone: "UTC" })}
            </text>
          ))}
          {lines.without && <path className="line without" d={lines.without} />}
          <path className="line actual" d={lines.actual} />
          {at !== null && (
            <g>
              <line className="cursor" x1={x(actual[at]!.time)} x2={x(actual[at]!.time)} y1={PAD.top} y2={HEIGHT - PAD.bottom} />
              {without && <circle className="dot without" cx={x(without[at]!.time)} cy={y(without[at]!.value)} r="4" />}
              <circle className="dot actual" cx={x(actual[at]!.time)} cy={y(actual[at]!.value)} r="4" />
            </g>
          )}
        </svg>
      </div>
    </figure>
  );
}

/** Round steps, and how many digits after the point it takes to write them. */
export function niceTicks(low: number, high: number): { ticks: number[]; digits: number } {
  const rough = (high - low || 1) / 5;
  const power = 10 ** Math.floor(Math.log10(rough));
  const factor = [1, 2, 2.5, 5, 10].find((m) => m * power >= rough)!;
  const step = factor * power;
  const ticks: number[] = [];
  for (let t = Math.floor(low / step); t * step < high + step; t++) ticks.push(t * step);
  const digits = Math.max(0, (factor === 2.5 ? 1 : 0) - Math.floor(Math.log10(step)));
  return { ticks, digits };
}

function monthStarts(from: number, to: number): number[] {
  const start = new Date(from);
  const months: number[] = [];
  for (let m = 1; ; m++) {
    const time = Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + m, 1);
    if (time > to) return months;
    months.push(time);
  }
}

function nearest(points: Point[], time: number): number {
  let low = 0;
  let high = points.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (points[middle]!.time < time) low = middle + 1;
    else high = middle;
  }
  return low > 0 && time - points[low - 1]!.time < points[low]!.time - time ? low - 1 : low;
}
