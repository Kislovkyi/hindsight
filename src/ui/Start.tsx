import { useRef, useState } from "react";

export function Start({ error, onFile, onSample }: { error: string | null; onFile: (file: File) => void; onSample: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  return (
    <main className="start">
      <p className="name">hindsight</p>
      <h1>
        Which of your trades
        <br />
        were a mistake?
      </h1>
      <p className="lead">
        Not the ones that lost. The ones you keep repeating. Drop in your trading history and see which habits cost you money, and which only look
        that way.
      </p>

      <div
        className={over ? "drop over" : "drop"}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const file = e.dataTransfer.files[0];
          if (file) onFile(file);
        }}
      >
        <button type="button" className="button" onClick={() => input.current?.click()}>
          Choose a file
        </button>
        <span>or drop it here</span>
        <input
          ref={input}
          type="file"
          accept=".csv,.txt,.tsv,.htm,.html"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onFile(file);
            e.target.value = "";
          }}
        />
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <p>
        No file at hand?{" "}
        <button type="button" className="link" onClick={onSample}>
          Look at an invented trader
        </button>
      </p>

      <dl className="facts">
        <div>
          <dt>What it reads</dt>
          <dd>The HTML report of MetaTrader 5, trades from Binance and Kraken, and closed P&amp;L from Bybit. Any other CSV works too, you just say which column is which.</dd>
        </div>
        <div>
          <dt>Where your file goes</dt>
          <dd>Nowhere. Everything is calculated in this tab. There is no server, no account and no tracking. Once the page has loaded, it also works without a connection.</dd>
        </div>
      </dl>
    </main>
  );
}
