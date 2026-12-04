import { numberValidator } from './validators/number.js'
import { dateValidator } from './validators/date.js'
import { amountValidator } from './validators/amount.js'
import { stringValidator } from './validators/string.js'
import { boolValidator } from './validators/bool.js'
import { fundingSymbolValidator } from './validators/funding-symbol.js'
import { nullable } from './validators/nullable.js'
import { Model } from './model.js'

const boolFields = ['notify', 'hidden', 'renew', 'noClose']
const fields = {
id: 0,
  symbol: 1,
  side: 2,
  mtsCreate: 3,
  mtsUpdate: 4,
  amount: 5,
  flags: 6,
  status: 7,
  type: 8,
  rate: 11,
  period: 12,
  mtsOpening: 13,
  mtsLastPayout: 14,
  notify: 15,
  hidden: 16,
  renew: 18,
  rateReal: 19,
  noClose: 20,
  positionPair: 21
}

export class FundingCredit extends Model {
  constructor (data: unknown = {}) {
    super({ data, fields, boolFields })
  }

  static unserialize (data: unknown): Record<string, unknown> | Record<string, unknown>[] {
    return super.unserialize({ data, fields, boolFields })
  }

  static validate (data: unknown): Error | null {
    return super.validate({
      data, fields, boolFields,
      validators: {
        mtsCreate: dateValidator,
        mtsUpdate: dateValidator,
        mtsOpening: dateValidator,
        mtsLastPayout: dateValidator,
        amount: amountValidator,
        // FLAGS (6) is null and index 19 is a documented placeholder sent as
        // null in every docs example (rest-auth-funding-credits, -hist; G56).
        flags: nullable(numberValidator),
        rate: numberValidator,
        period: numberValidator,
        rateReal: nullable(numberValidator),
        notify: boolValidator,
        hidden: boolValidator,
        renew: boolValidator,
        noClose: boolValidator,
        status: stringValidator,
        symbol: fundingSymbolValidator,
        id: numberValidator
      }
    })
  }
}
