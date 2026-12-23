/** A plain decimal, signed or not: `'0.26'`, `'-0.00135'`, `'12'`. No exponent, no blanks. */
const DECIMAL = /^-?\d+(\.\d+)?$/

/**
 * A finite number, or the same value quoted as a decimal string.
 *
 * For slots Bitfinex documents as String and quotes in its examples but that
 * are also seen as numbers (`AMOUNT` and `FEES` of a movement).
 */
export function numericValidator (v: unknown): string | null {
  return Number.isFinite(v as number) || (typeof v === 'string' && DECIMAL.test(v))
    ? null
    : 'must be a number or a decimal string'
}
