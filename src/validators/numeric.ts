/**
 * A decimal, signed or not, with an optional exponent: `'0.26'`, `'-0.00135'`,
 * `'4e-7'`. The exponent is allowed because Bitfinex writes small values that
 * way elsewhere (docs/order-book-checksum.md). No blanks, no bare dot.
 */
const DECIMAL = /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i

/**
 * A finite number, or the same value quoted as a decimal string.
 *
 * For slots Bitfinex documents as String and quotes in its examples (`AMOUNT`
 * and `FEES` of a movement). Numbers stay accepted for compatibility.
 */
export function numericValidator (v: unknown): string | null {
  return Number.isFinite(v as number) || (typeof v === 'string' && DECIMAL.test(v))
    ? null
    : 'must be a number or a decimal string'
}
