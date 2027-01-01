/** What pairs are priced in. Coins are checked last, because everything can be bought with money. */
const MONEY = ["USDT", "USDC", "FDUSD", "PYUSD", "RLUSD", "TUSD", "BUSD", "USDP", "EURC", "EURI", "USD", "EUR", "GBP", "CHF", "JPY", "CAD", "AUD", "TRY", "BRL", "PLN", "AED", "DAI"];
const COINS = ["BTC", "XBT", "ETH", "BNB", "SOL", "DOT"];

/** A coin with one letter is rare, and ABNB is a share and not A for BNB. */
const PAIR = new RegExp(`^(.+?)[-_/]?(${MONEY.join("|")})$|^(.{2,}?)[-_/]?(${COINS.join("|")})$`);

/** "ETHBTC" into ETH and BTC. Without a currency at the end, like "ES" or "TSLA", it stays one word. */
export function splitPair(pair: string): [base: string, quote?: string] {
  const found = PAIR.exec(pair);
  return found ? [found[1] ?? found[3]!, found[2] ?? found[4]!] : [pair];
}
