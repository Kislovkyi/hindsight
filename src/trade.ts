/** One round trip: a position from the first entry to the moment it was flat again. */
export type Trade = {
  symbol: string;
  side: "long" | "short";
  openedAt: Date;
  closedAt: Date;
  /** Largest size the position had, in units of the base asset or in lots. */
  size: number;
  entry: number;
  exit: number;
  /** Fees, commission and swap. Positive means paid. */
  costs: number;
  /** What was left after costs. */
  net: number;
  /** What `costs` and `net` are paid in, if it is known. */
  currency?: string;
};

/** One execution. Exchanges export these; trades have to be put together from them. */
export type Fill = {
  time: Date;
  symbol: string;
  side: "buy" | "sell";
  price: number;
  quantity: number;
  /** In quote currency. */
  fee: number;
  /** Profit the exchange booked for this fill, before fees, if it says so. */
  realized?: number;
  /** The exchange says that this fill closes a position, without saying what it brought. */
  closing?: boolean;
  currency?: string;
};
