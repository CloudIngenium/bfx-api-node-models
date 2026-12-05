/**
 * Splits a prefixed Bitfinex trading symbol into `[base, quote]`.
 *
 * The first character (the `t`/`f` prefix) is always dropped. A pair with a
 * colon splits there (`tAVAX:USD` → `['AVAX', 'USD']`, `tBTCF0:USTF0` →
 * `['BTCF0', 'USTF0']`); a pair without one is two 3-letter codes
 * (`tBTCUSD` → `['BTC', 'USD']`). A funding symbol (`fUSD`) gives
 * `['USD', '']`, and `''` gives `['', '']`, as the old 3+3 split did.
 */
export function splitTradingSymbol (symbol: string): [string, string] {
  const pair = symbol.substring(1)
  const colon = pair.indexOf(':')

  if (colon === -1) return [pair.substring(0, 3), pair.substring(3)]
  return [pair.substring(0, colon), pair.substring(colon + 1)]
}
