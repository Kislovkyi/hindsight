import type { Judged } from "../analysis/luck.ts";
import { percent, type Amount } from "../format.ts";

type Props = { habits: Judged[]; amount: Amount; selected?: Set<string>; onToggle?: (id: string) => void };

export function HabitTable({ habits, amount, selected, onToggle }: Props) {
  return (
    <div className="scroll">
      <table className="ledger habits">
        <thead>
          <tr>
            <th>Trades …</th>
            <th className="number">Trades</th>
            <th className="number wide">Won</th>
            <th className="number wide">Average</th>
            <th className="number">Result</th>
            <th className="wide">Luck?</th>
          </tr>
        </thead>
        <tbody>
          {habits.map((h) => (
            <tr key={h.id}>
              <td>
                {onToggle ? (
                  <label className="check">
                    <input type="checkbox" checked={selected?.has(h.id) ?? false} onChange={() => onToggle(h.id)} />
                    <span>{h.label}</span>
                  </label>
                ) : (
                  h.label
                )}
              </td>
              <td className="number">{h.count}</td>
              <td className="number wide">{percent(h.winRate)}</td>
              <td className={h.average < 0 ? "number wide red" : "number wide"}>{amount(h.average, { sign: true })}</td>
              <td className={h.net < 0 ? "number strong red" : "number strong"}>{amount(h.net, { sign: true })}</td>
              <td className="verdict wide">{verdict(h.chance)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function verdict(chance: number): string {
  if (chance < 0.002) return "No";
  if (chance < 0.05) return `Hardly, ${Math.max(1, Math.round(chance * 100))} in 100`;
  if (chance > 0.95) return "Very likely";
  return `Possible, ${Math.round(chance * 100)} in 100`;
}
