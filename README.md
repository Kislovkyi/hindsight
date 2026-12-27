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
| Anything else | A CSV with closed trades or with single buys and sells. The app asks what the columns mean. |

## Habit or bad luck?

![An invented trader lost 517 USDT on 649 trades. Without two habits it would have been a gain of 1,429.](docs/images/review.png)

Slice a history into weekdays, hours, symbols, sizes and holding times, and something will always look terrible. Friday, for example. That is what most journals sell as insight.

To see how bad this gets I generated 1,000 traders who have no habits at all, with 300 random trades each. Testing every slice on its own at the usual 5% finds a "bad habit" in 67% of them. hindsight finds one in 5%.

It gets there by shuffling. Your results are dealt out to your trades in random order, 2,000 times. That destroys every real pattern but keeps the number of trades, the distribution of wins and losses, and all the slices. For each shuffled history it notes the most extreme slice anywhere. A habit of yours only counts if it beats nearly all of those. In the literature this is the max-T procedure of Westfall and Young. The code is about fifty lines in [`luck.ts`](src/analysis/luck.ts), and [a test](test/analysis.test.ts) keeps the false alarms in check.

What it cannot do: it looks back. A habit that was expensive for half a year is a good candidate for a rule, but "you would have made 1,429" is not a forecast.

## How it is put together

```
src/import     files into trades: CSV, number and date formats, MetaTrader reports
src/analysis   trades into habits, and habits into verdicts
src/ui         React components, charts are plain SVG
```

A few things that took more thought than expected:

- **Exchanges export fills, not trades.** One trade can be twelve partial fills, and a single sell can close a long and open a short. [`fills.ts`](src/import/fills.ts) puts them back together and splits the fee between the two.
- **MetaTrader translates its reports.** Column names depend on the language of the terminal, so [`mt5.ts`](src/import/mt5.ts) recognises rows by their shape instead.
- **Two findings can be the same trades.** Whoever jumps back in after a loss often does it with double size. The app shows the costlier one and folds the other away, so nothing is counted twice.

```sh
npm test        # 44 tests, including the 200 traders without habits
npm run build   # static files in dist/, works from any folder
```

## License

[MIT](LICENSE)
