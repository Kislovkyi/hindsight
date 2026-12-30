import { useMemo, useState } from "react";
import { limit, reaching, type Judged } from "../analysis/luck.ts";
import { useWidth } from "./useWidth.ts";

type Props = { luck: number[]; habits: Judged[] };

const PAD = { left: 1, right: 8 };
const ROW = 26;
const BARS = 120;
const AXIS = 44;
/** The table says "Trades …" above these. Here they stand alone. */
const short = (label: string) => label.replace(/^that were /, "");
/** Of a letter in a label. Only decides where there is room for it. */
const LETTER = 7;
/** Bars are at least this wide, and between two of them the paper shows. */
const THINNEST = 7;

/** What luck can do, as a histogram, and where the habits are in it. */
export function Luck({ luck, habits }: Props) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);

  const histories = luck.length.toLocaleString("en");
  const line = limit(luck);
  const { end, step, bars } = useMemo(() => histogram(luck, habits, (width - PAD.left - PAD.right) / THINNEST), [luck, habits, width]);
  const highest = Math.max(...bars);
  const x = (distance: number) => PAD.left + (distance / end) * (width - PAD.left - PAD.right);
  const marks = place(habits, x, width);
  const top = (marks.at(-1)?.y ?? 0) + 48;
  const bottom = top + BARS;
  const at = hover === null ? null : ((hover - PAD.left) / (width - PAD.left - PAD.right)) * end;

  return (
    <figure className="luck">
      <figcaption>
        <p className="prose">
          This is what luck can do: {histories} shuffled histories, each with the slice that is furthest from the rest. At most one in twenty gets past
          the dashed line. A habit has to.
        </p>
        <span className="reading">{at !== null && `${reaching(luck, at).toLocaleString("en")} of ${histories} get to ${at.toFixed(1)}`}</span>
      </figcaption>
      <div ref={ref}>
        <svg
          width={width}
          height={bottom + AXIS}
          role="img"
          aria-label={`The most extreme slices of ${histories} shuffled histories. One in twenty is further than ${line.toFixed(1)} standard errors from the rest. ${habits.map((h) => `Trades ${h.label}: ${h.distance.toFixed(1)}.`).join(" ")}`}
          onPointerMove={(e) => setHover(Math.min(width - PAD.right, Math.max(PAD.left, e.nativeEvent.offsetX)))}
          onPointerLeave={() => setHover(null)}
        >
          {bars.map((count, i) => {
            const height = (count / highest) * BARS;
            return count > 0 && <rect key={i} className="bar-of-luck" x={x(i * step)} y={bottom - height} width={Math.max(1, x(step) - x(0) - 1)} height={height} />;
          })}
          <line className="limit" x1={x(line)} x2={x(line)} y1={top - 18} y2={bottom} />
          {marks.map(({ habit, at, y }) => (
            <g key={habit.id} className={habit.distance > line ? "mark" : "mark doubtful"}>
              <line x1={at} x2={at} y1={y} y2={bottom} />
              <circle cx={at} cy={y} r="4.5" />
            </g>
          ))}
          {marks.map(({ habit, y, text }) => (
            <text key={habit.id} className={habit.distance > line ? "label" : "label doubtful"} x={text.x} y={y + text.up} dy="0.34em" textAnchor={text.anchor}>
              {short(habit.label)}
            </text>
          ))}
          <line className="zero" x1={PAD.left} x2={width - PAD.right} y1={bottom} y2={bottom} />
          {ticks(end).map((t) => (
            <text key={t} className="axis" x={x(t)} y={bottom + 17} textAnchor={t ? "middle" : "start"}>
              {t}
            </text>
          ))}
          <text className="axis" x={PAD.left} y={bottom + 37}>
            like the rest
          </text>
          <text className="axis" x={width - PAD.right} y={bottom + 37} textAnchor="end">
            standard errors away from it
          </text>
          {hover !== null && <line className="cursor" x1={hover} x2={hover} y1={top - 18} y2={bottom} />}
        </svg>
      </div>
    </figure>
  );
}

/**
 * One row for each habit, the furthest at the top. Then a label on the left of its mark crosses no other
 * mark. If it is too long for both sides, it goes above.
 */
function place(habits: Judged[], x: (distance: number) => number, width: number) {
  let y = 12;
  return [...habits]
    .sort((a, b) => b.distance - a.distance)
    .map((habit) => {
      const at = x(habit.distance);
      const long = short(habit.label).length * LETTER;
      const text =
        long + 11 < at
          ? { x: at - 11, up: 0, anchor: "end" as const }
          : long + 11 < width - at
            ? { x: at + 11, up: 0, anchor: "start" as const }
            : { x: Math.max(0, Math.min(at - long / 2, width - long)), up: -20, anchor: "start" as const };
      if (text.up) y += 18;
      const mark = { habit, at, y, text };
      y += ROW;
      return mark;
    });
}

/**
 * Bars of the same width from 0 on. A single history far outside would squeeze all others together,
 * so what is further than nearly all of them and every habit is counted in the last bar.
 */
export function histogram(luck: number[], habits: Judged[], most: number): { end: number; step: number; bars: number[] } {
  const nearlyAll = luck[Math.floor(luck.length * 0.995)] ?? 0;
  const far = Math.max(1, nearlyAll, ...habits.map((h) => h.distance)) * 1.04;
  const step = [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10].find((s) => far / s <= most) ?? far / most;
  const bars = Array.from({ length: Math.ceil(far / step) }, () => 0);
  for (const distance of luck) bars[Math.min(bars.length - 1, Math.floor(distance / step))]!++;
  return { end: bars.length * step, step, bars };
}

function ticks(end: number): number[] {
  const step = [1, 2, 5, 10, 20, 50].find((s) => end / s <= 8) ?? Math.ceil(end / 8);
  return Array.from({ length: Math.floor(end / step) + 1 }, (_, i) => i * step);
}
