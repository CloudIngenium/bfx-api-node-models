import { numberValidator } from './validators/number.js'
import { amountValidator } from './validators/amount.js'
import { priceValidator } from './validators/price.js'
import { symbolValidator } from './validators/symbol.js'
import { dateValidator } from './validators/date.js'
import { nullable } from './validators/nullable.js'
import { Model } from './model.js'
import { splitTradingSymbol } from './util/split-trading-symbol.js'

// Field indices per docs.bitfinex.com/reference/rest-public-tickers (trading
// pair row) — see docs/positional-index-truth-table.md. This is the
// symbol-prefixed shape: a bare GET /v2/ticker/<sym> row has no SYMBOL, so
// callers splice it in (RESTv2.ticker does exactly that).
//
// FIRST_TRADE (index 11) was appended by Bitfinex on 2026-09-23 and is
// `int | null` — null for a newly listed pair with no executed trades. It is
// validated as nullable because a peer replaying a pre-append 11-element row
// leaves it undefined.
const fields = {
symbol: 0,
  bid: 1,
  bidSize: 2,
  ask: 3,
  askSize: 4,
  dailyChange: 5,
  dailyChangePerc: 6,
  lastPrice: 7,
  volume: 8,
  high: 9,
  low: 10,
  firstTrade: 11
}

export class TradingTicker extends Model {
  constructor (data: unknown = {}) {
    super({ data, fields })
  }

  static unserialize (data: unknown): Record<string, unknown> | Record<string, unknown>[] {
    return super.unserialize({ data, fields })
  }

  quote (): string { return splitTradingSymbol(this.symbol as string || '')[1] }
  base (): string { return splitTradingSymbol(this.symbol as string || '')[0] }

  static validate (data: unknown): Error | null {
    return super.validate({
      data, fields,
      validators: {
        symbol: symbolValidator,
        bid: priceValidator,
        bidSize: amountValidator,
        ask: priceValidator,
        askSize: amountValidator,
        dailyChange: numberValidator,
        dailyChangePerc: numberValidator,
        lastPrice: priceValidator,
        volume: numberValidator,
        high: priceValidator,
        low: priceValidator,
        firstTrade: nullable(dateValidator)
      }
    })
  }
}
