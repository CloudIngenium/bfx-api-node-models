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
 * are upstream's and unverified: the test fixture was built to fit them (see
 * its `_meta`), and `bidPeriod: 4` may be off by one (the funding ticker puts
 * BID_PERIOD at 3, BID_SIZE at 4). Kept because it is a public export. For
 * bid/ask history, record FundingTicker snapshots yourself; for rate history,
 * use Candle with the key `trade:<tf>:f<CCY>:p<N>`.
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
