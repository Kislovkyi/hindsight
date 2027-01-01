import { useMemo, useState } from "react";
import { currencyOf, pools } from "../analysis/currency.ts";
import { FEWEST, findHabits } from "../analysis/habits.ts";
import { CONVINCING, judge, type Judged } from "../analysis/luck.ts";
import { belongsTo, type Selection } from "../analysis/selection.ts";
import { curve, summarize } from "../analysis/summary.ts";
import { amounts, percent, plural } from "../format.ts";
import type { Trade } from "../trade.ts";
import { Curve } from "./Curve.tsx";
import { HabitTable } from "./HabitTable.tsx";
import { HourMap } from "./HourMap.tsx";
import { Luck } from "./Luck.tsx";
import { nameOf, Part } from "./Part.tsx";
import { TradeTable } from "./TradeTable.tsx";

type Props = {
  name: string;
  sample: boolean;
  /** Every trade in the file. */
  history: Trade[];
  notes: string[];
  shift: number;
  onShift: (hours: number) => void;
  onClose: () => void;
};

export function Review({ name, sample, history, notes, shift, onShift, onClose }: Props) {
  const currencies = useMemo(() => pools(history), [history]);
  const everything: Selection = currencies.length > 1 ? { pool: currencies[0]![0] } : {};
  const [selection, setSelection] = useState(everything);
  const within = useMemo(() => belongsTo(selection), [selection]);
  const trades = useMemo(() => history.filter(within), [history, within]);
  const whole = trades.length === currencies[0]![1] && selection.pool === everything.pool;
  const enough = trades.length >= FEWEST;

  const summary = useMemo(() => summarize(trades), [trades]);
  const { habits: judged, luck } = useMemo(
    () => judge(trades.map((t) => t.net), enough ? findHabits(history, { within }) : []),
    [enough, trades, history, within],
  );
  const costly = useMemo(() => withoutEchoes(judged.filter((h) => h.net < 0 && h.chance < CONVINCING)), [judged]);
  const rewarding = judged.filter((h) => h.net > 0 && h.chance < CONVINCING).sort((a, b) => b.net - a.net);
  const doubtful = judged.filter((h) => h.net < 0 && h.chance >= CONVINCING).sort((a, b) => a.net - b.net).slice(0, 6);

  const [chosen, setChosen] = useState<Set<string> | null>(null);
  const dropped = chosen ?? new Set(costly.main.map((h) => h.id));
  const toggle = (id: string) => {
    const next = new Set(dropped);
    if (!next.delete(id)) next.add(id);
    setChosen(next);
  };

  const out = useMemo(() => new Set(judged.filter((h) => dropped.has(h.id)).flatMap((h) => h.members)), [judged, dropped]);
  const without = trades.reduce((sum, t, i) => (out.has(i) ? sum : sum + t.net), 0);
  const unit = currencyOf(trades);
  const amount = useMemo(() => amounts(trades), [trades]);
  const money = (value: number) => `${amount(value, { sign: true })}${unit && ` ${unit}`}`;

  const head = (
    <>
      <header className="bar">
        <p className="name">hindsight</p>
        <p className="source">{sample ? "An invented trader" : name}</p>
        <label className="shift">
          Move times by
          <select value={shift} onChange={(e) => onShift(Number(e.target.value))}>
            {Array.from({ length: 27 }, (_, i) => i - 12).map((h) => (
              <option key={h} value={h}>
                {h === 0 ? "0 h" : `${h > 0 ? "+" : "−"}${Math.abs(h)} h`}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="link" onClick={onClose}>
          Open another file
        </button>
      </header>

      <Part
        history={history}
        currencies={currencies}
        selection={selection}
        onChange={(next) => {
          setSelection(next);
          setChosen(null); // the habits of another part are other ones
        }}
      />
    </>
  );

  if (!trades.length) {
    return (
      <main className="review">
        {head}
        <h1 className="nothing">No trades in this part.</h1>
      </main>
    );
  }
  return (
    <main className="review">
      {head}

      <section className="balance" aria-live="polite">
        <h1>
          {summary.net >= 0 ? "You made" : "You lost"} <span className={summary.net < 0 ? "red" : undefined}>{amount(Math.abs(summary.net))}</span>
          {unit && ` ${unit}`} on {summary.count.toLocaleString("en")} {summary.count === 1 ? "trade" : "trades"}.
        </h1>
        {dropped.size > 0 ? (
          <dl className="sum">
            <div>
              <dt>All trades</dt>
              <dd className={summary.net < 0 ? "red" : undefined}>{amount(summary.net, { sign: true })}</dd>
            </div>
            <div>
              <dt>
                {out.size} trades you could have skipped
              </dt>
              <dd className={without - summary.net < 0 ? "red" : undefined}>{amount(without - summary.net, { sign: true })}</dd>
            </div>
            <div className="total">
              <dt>What would have been left</dt>
              <dd className={without < 0 ? "red" : undefined}>{amount(without, { sign: true })}</dd>
            </div>
          </dl>
        ) : (
          <p className="lead">{enough ? "Tick a habit below to see your result without it." : `It takes at least ${FEWEST} trades to tell a habit from luck.`}</p>
        )}
      </section>

      {currencies.length > 1 && (
        <p className="prose">
          {elsewhere(currencies.filter(([pool]) => pool !== selection.pool))} not in here, because different currencies cannot be added up. You can look at
          them on their own.
        </p>
      )}

      <Curve actual={curve(trades)} without={dropped.size ? curve(trades, (i) => !out.has(i)) : null} money={money} />

      <p className="prose">
        You win {percent(summary.winRate)} of the time. An average win brings {amount(summary.averageWin)}, an average loss takes{" "}
        {amount(-summary.averageLoss)}. {summary.costs > 0 && `Fees and commission took ${amount(summary.costs)}. `}
        The deepest fall from a high was {amount(summary.drawdown)}.{notes.length > 0 && ` ${notes.join(" ")}`}
      </p>

      {enough && (
        <section>
          <h2>What costs you money</h2>
          {!whole && (
            <p className="prose">
              This is only a part of your history, and every part you try is one more chance for bad luck to look like a habit. Whoever goes through four of
              them finds one that is not there in about one of five cases.
            </p>
          )}
          {costly.main.length ? (
            <>
              <p className="prose">
                These are too consistent to be bad luck. Out of 2,000 histories with your results in random order, fewer than one in twenty has a slice that
                stands out this much. Skipping them would have helped then. It is a good bet for next time, not a promise.
              </p>
              <HabitTable amount={amount} habits={costly.main} selected={dropped} onToggle={toggle} />
              {costly.echoes.length > 0 && (
                <details>
                  <summary>
                    {costly.echoes.length === 1 ? "One more says" : `${costly.echoes.length} more say`} nearly the same about the same trades
                  </summary>
                  <HabitTable amount={amount} habits={costly.echoes} selected={dropped} onToggle={toggle} />
                </details>
              )}
            </>
          ) : (
            <p className="prose">
              No habit stands out from chance. Either you trade the same way all the time, or there are not enough trades yet to tell. {trades.length < 200 && "A few hundred trades make a big difference."}
            </p>
          )}
          {judged.length > 0 && <Luck luck={luck} habits={[...costly.main, ...doubtful.slice(0, 1)]} />}
        </section>
      )}

      {rewarding.length > 0 && (
        <section>
          <h2>What works for you</h2>
          <HabitTable amount={amount} habits={rewarding} />
        </section>
      )}

      {doubtful.length > 0 && (
        <section>
          <h2>What only looks bad</h2>
          <p className="prose">These lost money too, but luck alone often looks like this. Do not change anything because of them.</p>
          <HabitTable amount={amount} habits={doubtful} selected={dropped} onToggle={toggle} />
        </section>
      )}

      <section>
        <h2>Day and hour</h2>
        <HourMap trades={trades} unit={unit} />
      </section>

      <section>
        <h2>All trades</h2>
        <TradeTable amount={amount} trades={trades} dropped={out} />
      </section>
    </main>
  );
}

/**
 * "Opened right after a loss" and "twice the usual size" may describe the same trades. The
 * costlier one stays, the other is an echo if most of its trades are already covered.
 */
export function withoutEchoes(habits: Judged[]): { main: Judged[]; echoes: Judged[] } {
  const main: Judged[] = [];
  const echoes: Judged[] = [];
  const covered = new Set<number>();
  for (const habit of [...habits].sort((a, b) => a.net - b.net)) {
    const known = habit.members.filter((m) => covered.has(m)).length;
    if (known > habit.members.length * 0.6) {
      echoes.push(habit);
    } else {
      main.push(habit);
      habit.members.forEach((m) => covered.add(m));
    }
  }
  return { main, echoes };
}

/** "31 trades with a result in BTC and 4 in EUR are" */
function elsewhere(others: [pool: string, count: number][]): string {
  const [[pool, count], ...more] = others as [[string, number], ...[string, number][]];
  const first = `${plural(count, "trade", "trades")} with a result in ${nameOf(pool)}`;
  const rest = more.map(([pool, count]) => `${count.toLocaleString("en")} in ${nameOf(pool)}`);
  const all = new Intl.ListFormat("en-GB").format([first, ...rest]);
  return `${all} ${count === 1 && !more.length ? "is" : "are"}`;
}
