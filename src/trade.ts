import { numberValidator } from './validators/number.js'
import { dateValidator } from './validators/date.js'
import { amountValidator } from './validators/amount.js'
import { stringValidator } from './validators/string.js'
import { boolValidator } from './validators/bool.js'
import { priceValidator } from './validators/price.js'
import { symbolValidator } from './validators/symbol.js'
import { currencyValidator } from './validators/currency.js'
import { nullable } from './validators/nullable.js'
import { Model } from './model.js'
import { Order } from './order.js'

// Field indices per docs.bitfinex.com/reference/rest-auth-trades (see
// docs/positional-index-truth-table.md). CID (index 11) is null for trades of
// orders placed without a client id, and absent on 11-element rows.
const boolFields = ['maker']
const fields = {
id: 0,
  symbol: 1,
  mtsCreate: 2,
  orderID: 3,
  execAmount: 4,
  execPrice: 5,
  orderType: 6,
  orderPrice: 7,
  maker: 8,
  fee: 9,
  feeCurrency: 10,
  cid: 11
}

export class Trade extends Model {
  constructor (data: unknown = {}) {
    super({ data, fields, boolFields })
  }

  static unserialize (data: unknown): Record<string, unknown> | Record<string, unknown>[] {
    return super.unserialize({ data, fields, boolFields })
  }

  static validate (data: unknown): Error | null {
    return super.validate({
      data, fields, boolFields,
      // MAKER: 1 if maker, -1 if taker (docs: rest-auth-trades, ws-auth-trades).
      boolFalseValues: { maker: [-1] },
      validators: {
        id: numberValidator,
        symbol: symbolValidator,
        mtsCreate: dateValidator,
        orderID: numberValidator,
        execAmount: amountValidator,
        execPrice: priceValidator,
        orderType: (v: unknown) => stringValidator(v as string, Object.values(Order.type)),
        orderPrice: priceValidator,
        maker: boolValidator,
        // A `te` (trade executed) row carries FEE and FEE_CURRENCY as null: the fee
        // arrives on the matching `tu` (trade update). Both are nullable for that reason.
        fee: nullable(numberValidator),
        feeCurrency: nullable(currencyValidator),
        cid: nullable(numberValidator)
      }
    })
  }
}
