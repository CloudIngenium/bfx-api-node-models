import { numberValidator } from './validators/number.js'
import { dateValidator } from './validators/date.js'
import { amountValidator } from './validators/amount.js'
import { stringValidator } from './validators/string.js'
import { currencyValidator } from './validators/currency.js'
import { nullable } from './validators/nullable.js'
import { objectValidator } from './validators/object.js'
import { Model } from './model.js'

const fields = {
id: 0,
  currency: 1,
  currencyName: 2,
  remark: 4,
  mtsStarted: 5,
  mtsUpdated: 6,
  status: 9,
  amount: 12,
  fees: 13,
  destinationAddress: 16,
  memo: 17,
  transactionId: 20,
  note: 21,
  bankFees: 24,
  bankRouterId: 25,
  externalBankMovId: 28,
  externalBankMovStatus: 29,
  externalBankMovDescription: 30,
  externalBankAccInfo: 31
}

export class MovementInfo extends Model {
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
        id: numberValidator,
        currency: currencyValidator,
        currencyName: stringValidator,
        // The doc's wire example sends null for the address, memo and
        // transaction id. Null bank fields and remark on a crypto movement are
        // assumed: the page has no crypto example.
        remark: nullable(stringValidator),
        mtsStarted: dateValidator,
        mtsUpdated: dateValidator,
        status: stringValidator,
        amount: amountValidator,
        fees: numberValidator,
        destinationAddress: nullable(stringValidator),
        memo: nullable(stringValidator),
        transactionId: nullable(stringValidator),
        note: nullable(stringValidator),
        bankFees: nullable(numberValidator),
        bankRouterId: nullable(numberValidator),
        externalBankMovId: nullable(stringValidator),
        externalBankMovStatus: nullable(stringValidator),
        externalBankMovDescription: nullable(stringValidator),
        externalBankAccInfo: nullable(objectValidator)
      }
    })
  }
}
