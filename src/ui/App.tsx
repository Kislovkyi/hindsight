import { useEffect, useMemo, useState } from "react";
import { decode, readText, type ImportResult } from "../import/file.ts";
import { sampleTrades } from "../sample.ts";
import type { Trade } from "../trade.ts";
import { ColumnPicker } from "./ColumnPicker.tsx";
import { Review } from "./Review.tsx";
import { Start } from "./Start.tsx";

type Loaded = { name: string; trades: Trade[]; notes: string[]; sample?: boolean };

/** Fewer trades than this say more about luck than about habits. */
const FEWEST = 30;

export function App() {
  const [loaded, setLoaded] = useState<Loaded | null>(() => (location.hash === "#example" ? example() : null));
  const [pending, setPending] = useState<{ name: string; result: Extract<ImportResult, { kind: "needs-mapping" }> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shift, setShift] = useState(0);

  const open = (name: string, trades: Trade[], notes: string[]) => {
    if (trades.length < FEWEST) {
      setError(`Found ${trades.length} closed trades in ${name}. It takes at least ${FEWEST} to say anything useful.`);
      return;
    }
    setError(null);
    setPending(null);
    setShift(0);
    setLoaded({ name, trades, notes });
  };

  const readFile = async (file: File) => {
    setError(null);
    const result = readText(decode(new Uint8Array(await file.arrayBuffer())));
    if (result.kind === "ready") open(file.name, result.trades, result.notes);
    else if (result.kind === "needs-mapping") setPending({ name: file.name, result });
    else setError(result.reason);
  };

  const trades = useMemo(() => (loaded ? shifted(loaded.trades, shift) : []), [loaded, shift]);
  useEffect(() => {
    // braces, because newer browsers return a promise here and React would take it for a cleanup
    window.scrollTo(0, 0);
  }, [loaded, pending]);

  if (loaded) {
    return (
      <Review
        key={loaded.name}
        name={loaded.name}
        sample={loaded.sample ?? false}
        trades={trades}
        notes={loaded.notes}
        shift={shift}
        onShift={setShift}
        onClose={() => {
          setLoaded(null);
          history.replaceState(null, "", location.pathname);
        }}
      />
    );
  }
  if (pending) {
    return (
      <ColumnPicker
        name={pending.name}
        header={pending.result.header}
        rows={pending.result.rows}
        guess={pending.result.guess}
        error={error}
        onDone={(imported) => open(pending.name, imported.trades, imported.notes)}
        onCancel={() => {
          setPending(null);
          setError(null);
        }}
      />
    );
  }
  return <Start error={error} onFile={readFile} onSample={() => setLoaded(example())} />;
}

const example = (): Loaded => ({ name: "an invented trader", trades: sampleTrades(), notes: [], sample: true });

function shifted(trades: Trade[], hours: number): Trade[] {
  if (!hours) return trades;
  const move = (date: Date) => new Date(date.getTime() + hours * 3_600_000);
  return trades.map((t) => ({ ...t, openedAt: move(t.openedAt), closedAt: move(t.closedAt) }));
}
