import { useState } from "react";
import { FIELDS, missingFields, readTable, type Field, type Imported, type Mapping } from "../import/table.ts";

type Props = {
  name: string;
  header: string[];
  rows: string[][];
  guess: Mapping;
  error: string | null;
  onDone: (imported: Imported) => void;
  onCancel: () => void;
};

/** For files nobody has seen before: shows the first rows and asks what each column means. */
export function ColumnPicker({ name, header, rows, guess, error, onDone, onCancel }: Props) {
  const [mapping, setMapping] = useState<Mapping>(guess);
  const missing = missingFields(mapping);

  const assign = (column: number, field: Field | "") => {
    const next: Mapping = {};
    for (const [key, value] of Object.entries(mapping) as [Field, number][]) {
      if (value !== column && key !== field) next[key] = value;
    }
    if (field) next[field] = column;
    setMapping(next);
  };
  const fieldOf = (column: number) => (Object.entries(mapping) as [Field, number][]).find(([, c]) => c === column)?.[0] ?? "";

  return (
    <main className="picker">
      <p className="name">hindsight</p>
      <h1>What is in these columns?</h1>
      <p className="lead">
        {name} is not a format this tool knows. Say what the columns mean. It can be a list of closed trades or a list of single buys and sells.
      </p>
      <div className="scroll">
        <table className="ledger">
          <thead>
            <tr>
              {header.map((title, i) => (
                <th key={i}>
                  <label>
                    <span>{title || `Column ${i + 1}`}</span>
                    <select value={fieldOf(i)} onChange={(e) => assign(i, e.target.value as Field | "")}>
                      <option value="">Ignore</option>
                      {(Object.entries(FIELDS) as [Field, string][]).map(([field, label]) => (
                        <option key={field} value={field}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 5).map((row, i) => (
              <tr key={i}>
                {header.map((_, c) => (
                  <td key={c}>{row[c]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hint">
        {missing.length ? `Still missing: ${missing.map((f) => FIELDS[f].toLowerCase()).join(", ")}.` : "That is enough to start."}
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <p className="actions">
        <button type="button" className="button" disabled={missing.length > 0} onClick={() => onDone(readTable(rows, mapping))}>
          Read the trades
        </button>
        <button type="button" className="link" onClick={onCancel}>
          Choose another file
        </button>
      </p>
    </main>
  );
}
