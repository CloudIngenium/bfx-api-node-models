import { numberValidator } from './validators/number.js'
import { dateValidator } from './validators/date.js'
import { amountValidator } from './validators/amount.js'
import { flagValidator } from './validators/flag.js'
import { priceValidator } from './validators/price.js'
import { symbolValidator } from './validators/symbol.js'
import { nullable } from './validators/nullable.js'
import { Model } from './model.js'

// Field indices per docs.bitfinex.com/reference/rest-public-liquidations (see
// docs/positional-index-truth-table.md). Index 11 is named `liquidationPrice`
// after upstream bitfinexcom/bfx-api-node-models PR #59; the docs page calls
// it PRICE_ACQUIRED. It is null on some live rows. IS_MATCH / IS_MARKET_SOLD
// are the wire 0/1 and, with no boolFields here, stay numbers.
const fields = {
posId: 1,
  mtsUpdated: 2,
  symbol: 4,
  amount: 5,
  basePrice: 6,
  isMatch: 8,
  isMarketSold: 9,
  liquidationPrice: 11
}

/**
 * GET /liquidations/hist wraps every row one level deeper than other
 * collections: [[["pos", ...]], [["pos", ...]], ...]. Peel that level off so a
 * full response decodes to one object per row instead of one-element arrays.
 * Unwrapped per element, so a mixed collection decodes every row. A bare
 * row (scalar elements) passes through unchanged.
 */
function unwrapRows (data: unknown): unknown {
  if (!Array.isArray(data) || !Array.isArray(data[0])) return data
  return data.map((e) => (Array.isArray(e) && e.length === 1 && Array.isArray(e[0]) ? e[0] : e))
}

export class Liquidations extends Model {
  constructor (data: unknown = {}) {
    super({ data, fields })
  }

  /**
   * Wire index 11 under the name docs.bitfinex.com/reference/rest-public-liquidations
   * gives it, PRICE_ACQUIRED. An alias of `liquidationPrice`, which keeps its
   * name for compatibility (G83): reading one reads the other, and setting
   * either (by assignment or as object data to the constructor) sets index 11.
   * Setting `priceAcquired` to `undefined` is ignored, so a spread record with
   * an empty `priceAcquired` keeps `liquidationPrice`. Object data that sets
   * both keys to values: the later key wins (Object.assign order).
   *
   * Not a wire field: serialize()/toJS() and unserialize() never carry it,
   * and the plain rows of a collection instance do not have it (a collection
   * instance reads `null`).
   */
  get priceAcquired (): number | null {
    return (this.liquidationPrice as number | null | undefined) ?? null
  }

  set priceAcquired (v: number | null | undefined) {
    if (v !== undefined) this.liquidationPrice = v
  }

  static unserialize (data: unknown): Record<string, unknown> | Record<string, unknown>[] {
    return super.unserialize({ data: unwrapRows(data), fields })
  }

  static validate (data: unknown): Error | null {
    return super.validate({
      data: unwrapRows(data), fields,
      validators: {
        posId: numberValidator,
        mtsUpdated: dateValidator,
        symbol: symbolValidator,
        amount: amountValidator,
        basePrice: priceValidator,
        isMatch: flagValidator,
        isMarketSold: flagValidator,
        liquidationPrice: nullable(priceValidator)
      }
    })
  }
}
