import { numberValidator } from './validators/number.js'
import { dateValidator } from './validators/date.js'
import { numericValidator } from './validators/numeric.js'
import { stringValidator } from './validators/string.js'
import { currencyValidator } from './validators/currency.js'
import { nullable } from './validators/nullable.js'
import { Model } from './model.js'

const fields = {
id: 0,
  currency: 1,
  currencyName: 2,
  mtsStarted: 5,
  mtsUpdated: 6,
  status: 9,
  amount: 12,
  fees: 13,
  destinationAddress: 16,
  paymentId: 17,
  transactionId: 20,
  note: 21
}

export class Movement extends Model {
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
        mtsStarted: dateValidator,
        mtsUpdated: dateValidator,
        status: stringValidator,
        // The doc types AMOUNT and FEES as String and quotes them in its examples
        amount: numericValidator,
        fees: numericValidator,
        // A wire transfer has no address and no transaction hash (the
        // movement-info example sends null for both).
        destinationAddress: nullable(stringValidator),
        // PAYMENT_ID is "if relevant": a memo/tag currency sends a string,
        // every other movement sends null.
        paymentId: nullable(stringValidator),
        transactionId: nullable(stringValidator),
        // WITHDRAW_TRANSACTION_NOTE is optional: the doc's examples send null.
        note: nullable(stringValidator)
      }
    })
  }
}
