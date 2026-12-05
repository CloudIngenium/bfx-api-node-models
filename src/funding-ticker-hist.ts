import { numberValidator } from './validators/number.js'
import { dateValidator } from './validators/date.js'
import { priceValidator } from './validators/price.js'
import { fundingSymbolValidator } from './validators/funding-symbol.js'
import { Model } from './model.js'

const fields = {
symbol: 0,
  bid: 2,
  bidPeriod: 4,
  ask: 5,
  mtsUpdate: 15
}

/**
 * A funding row of GET /tickers/hist.
 *
 * Unverifiable against the live API (G82): on 2026-12-05,
 * `/tickers/hist?symbols=fUSD` returned `[]` and `?symbols=ALL` returned only
 * `t` rows, and docs.bitfinex.com/reference/rest-public-tickers-history
 * documents only the trading row (SYMBOL, BID, ASK, MTS). The indices above
 * come from the recorded fixture, not from a row Bitfinex serves today. Kept
 * because it is a public export; for funding history use FundingTicker
 * snapshots or the candles endpoint.
 */
export class FundingTickerHist extends Model {
  constructor (data: unknown = {}) {
    super({ data, fields })
  }

  static unserialize (data: unknown): Record<string, unknown> | Record<string, unknown>[] {
    return super.unserialize({ data, fields })
  }

  static validate (data: unknown): Error | null {
    return super.validate({
      data, fields,
      validators: {
        symbol: fundingSymbolValidator,
        bid: priceValidator,
        bidPeriod: numberValidator,
        ask: priceValidator,
        mtsUpdate: dateValidator
      }
    })
  }
}
