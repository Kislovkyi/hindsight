# hindsight

Drop in your trading history and see which habits cost you money, and which only look that way.

<a href="https://kislovkyi.github.io/hindsight/#example"><picture>
  <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/images/cover-dark.png">
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/cover-light.png">
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/cover-dark.webp">
  <img src="docs/images/cover-light.webp" alt="An invented trader lost 517 USDT on 649 trades. A second line shows a gain of 1,429 without two habits." width="100%">
</picture></a>

**[Try it in your browser](https://kislovkyi.github.io/hindsight/)** or look at [an invented trader](https://kislovkyi.github.io/hindsight/#example).

Most trading journals show you forty charts and leave the rest to you. This one looks for things you do again and again, such as jumping back in after a loss, trading late at night or doubling your size, and tells you what each of them did to your account. Then it checks every finding against plain luck before it accuses you of anything.

Your file never leaves the browser. There is no server and no account.

## Run it yourself

```sh
npm install
npm run dev
```

Open `http://localhost:5173/#example` to look at an invented trader with two bad habits built in.

| Source | What to export |
| --- | --- |
| MetaTrader 5 | History, right click, Report, HTML |
| Binance | Trade history as CSV, spot or futures |
| Bybit | Closed P&L as CSV |
| Kraken | Trades as CSV, spot and margin. Not the ledger |
| Anything else | A CSV with closed trades or with single buys and sells. The app asks what the columns mean. |

## Habit or bad luck?

![An invented trader lost 517 USDT on 649 trades. Without two habits it would have been a gain of 1,429.](docs/images/review.png)

Slice a history into weekdays, hours, symbols, sizes and holding times, and something will always look terrible. Friday, for example. That is what most journals sell as insight.

To see how bad this gets, [a simulation](simulation/false-alarms.ts) invents people whose choices make no difference at all, 1,000 of each kind with 300 trades each, and counts how many of them are accused of something:

| | every slice on its own | hindsight | and every quarter of the history |
| --- | ---: | ---: | ---: |
| every trade alike | 61.1% | 5.7% | 24.6% |
| four coins, one of them wild | 67.7% | 4.4% | 21.9% |
| every tenth trade three times as big | 62.0% | 4.5% | 20.3% |
| minutes to days, longer moves further | 65.5% | 5.0% | 21.2% |
| an account that grows fivefold | 63.2% | 5.7% | 24.7% |
| always the same stop and target | 63.7% | 3.6% | 17.1% |

5% is what it aims for. The last column is about people who are not content with that and look at each quarter on its own as well. `npm run simulate` repeats it.

It gets there by shuffling. Your results are dealt out to your trades in random order, 2,000 times. That destroys every real pattern but keeps the number of trades, the distribution of wins and losses, and all the slices. For each shuffled history it notes the most extreme slice anywhere. A habit of yours only counts if it beats nearly all of those. In the literature this is the max-T procedure of Westfall and Young. The code is in [`luck.ts`](src/analysis/luck.ts).

![A histogram of 2,000 shuffled histories. Most of their extreme slices are 1.5 to 3 standard errors from the rest. Two habits of the invented trader are at 4.8 and 5.3, a third slice at 2.6 is no further out than luck.](docs/images/luck.png)

The page draws this for every history. The invented trader has two habits that luck does not reach. The 4th to 6th trade of a day looks like a third one: tested on its own, anything above 2 is called significant. Among 27 slices, luck gets that far all the time.

**This was wrong at first.** The first version knew only the first row of that table, and there it was right. People who now and then take a bigger position were accused in 19% of all cases, because one variance for all trades makes a slice of big positions look extreme. Every slice has [a variance of its own](https://en.wikipedia.org/wiki/Welch%27s_t-test) now, and the tests know more kinds of people.

**A part of the history.** You can look at one symbol or a few months, and everything is calculated again. What came before a trade may lie outside of that part, so habits are always looked for in the whole file. Of the 99 trades that the invented trader opened right after a loss, [a file with one symbol at a time would show 40](test/analysis.test.ts). And every part you try is one more chance for bad luck, as the last column shows. The page says so next to the result.

What it cannot do: it looks back. A habit that was expensive for half a year is a good candidate for a rule, but "you would have made 1,429" is not a forecast.

## How it is put together

```
src/import     files into trades: CSV, number and date formats, MetaTrader reports
src/analysis   trades into habits, and habits into verdicts
src/ui         React components, charts are plain SVG
```

A few things that took more thought than expected:

- **Exchanges export fills, not trades.** One trade can be twelve partial fills, and a single sell can close a long and open a short. [`fills.ts`](src/import/fills.ts) puts them back together and splits the fee between the two.
- **A file can begin in the middle of a position.** If its closing fill is taken for the start of a new trade, everything after it is turned around, and every win is a loss. The profit that the exchange has booked for it gives it away.
- **Kraken writes every fee in money, even one that it took in coins.** Who buys 1 BTC then has 0.996 and can never sell the rest. [`kraken.ts`](src/import/kraken.ts) takes what the fees explain for sold, or the next trade would be added to one that is long over.
- **`1,234` can be two numbers and `03/04/2026` two days.** A single cell does not say which, but the rest of its column nearly always does. If not even that helps, the app says how it read them. See [`csv.ts`](src/import/csv.ts).
- **Currencies cannot be added up.** A loss of 0.01 BTC looks like nothing next to a gain of 100 EUR. Without exchange rates there is no common sum, so a report is about one currency at a time and says which trades are not in it. Stablecoins count as dollars. See [`currency.ts`](src/analysis/currency.ts).
- **MetaTrader translates its reports.** Column names depend on the language of the terminal, so [`mt5.ts`](src/import/mt5.ts) recognises rows by their shape instead.
- **Two findings can be the same trades.** Whoever jumps back in after a loss often does it with double size. The app shows the costlier one and folds the other away, so nothing is counted twice.

```sh
npm test        # including 900 traders without habits
npm run build   # static files in dist/, works from any folder
```

## License

[MIT](LICENSE)
