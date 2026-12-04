import assert from 'node:assert'
import { describe, test } from 'node:test'

import { FundingCredit, FundingLoan, FundingOffer } from '../dist/index.js'

/**
 * G56: validate() rejected every real funding loan and credit row, and the
 * offers-hist row. These are the docs.bitfinex.com example rows verbatim
 * (fetched 2026-12-04), so a validator that rejects one of them rejects what
 * Bitfinex documents it sends.
 */
const LOAN_ROWS: Record<string, () => unknown[]> = {
  // rest-auth-funding-loans
  loans: () => [2995368, 'fUST', 0, 1574077517000, 1574077517000, 100, null, 'ACTIVE', 'FIXED', null, null, 0.0024, 2, 1574077517000, 1574077517000, 0, null, null, 0, null, 0],
  // rest-auth-funding-loans-hist
  'loans-hist': () => [3027653, 'fUST', -1, 1702649922000, 1702649922000, 402.10731456, null, 'CLOSED', null, null, null, 0, 2, 1702649922000, 1702649958000, null, 0, null, 0, null, 0]
}

const CREDIT_ROWS: Record<string, () => unknown[]> = {
  // rest-auth-funding-credits
  credits: () => [26222883, 'fUST', 1, 1574013661000, 1574079687000, 350, null, 'ACTIVE', 'FIXED', null, null, 0.0024, 2, 1574013661000, 1574078487000, 0, null, null, 0, null, 0, 'tBTCUST'],
  // rest-auth-funding-credits-hist
  'credits-hist': () => [171988300, 'fUSD', 1, 1574230085000, 1574402835000, 50.70511182, null, 'CLOSED (expired)', 'FIXED', null, null, 0.00024799, 2, 1574230085000, 1574403364000, null, 0, null, 0, null, 0, 'tEOSUSD']
}

const OFFER_ROWS: Record<string, () => unknown[]> = {
  // rest-auth-funding-offers
  offers: () => [652606505, 'fETH', 1574000611000, 1574000611000, 0.29797676, 0.29797676, 'LIMIT', null, null, 0, 'ACTIVE', null, null, null, 0.0002, 2, 0, null, null, 0, null],
  // rest-auth-funding-offers-hist
  'offers-hist': () => [653170899, 'fUSD', 1574072620000, 1574072620000, 0, -57.9, null, null, null, null, 'EXECUTED at 0.0368% (57.9)', null, null, null, 0.000369, 2, 0, 0, null, null, null]
}

type ModelClass = {
  new (data: unknown): unknown
  validate (data: unknown): Error | null
  unserialize (data: unknown): unknown
}

const CASES: [string, ModelClass, Record<string, () => unknown[]>][] = [
  ['FundingLoan', FundingLoan, LOAN_ROWS],
  ['FundingCredit', FundingCredit, CREDIT_ROWS],
  ['FundingOffer', FundingOffer, OFFER_ROWS]
]

for (const [name, Model, rows] of CASES) {
  describe(`${name}: validate() accepts the rows Bitfinex sends (G56)`, () => {
    for (const [rowName, row] of Object.entries(rows)) {
      test(`the docs ${rowName} row: raw, unserialized and as an instance`, () => {
        assert.strictEqual(Model.validate(row()), null, 'raw')
        assert.strictEqual(Model.validate(Model.unserialize(row())), null, 'unserialize')
        assert.strictEqual(Model.validate(new Model(row())), null, 'instance')
      })
    }
  })
}

describe('funding models: the nullable slots still reject a wrong type (G56)', () => {
  test('FundingLoan FLAGS and index 19 reject a string', () => {
    const a = LOAN_ROWS.loans(); a[6] = 'x'
    assert.match(FundingLoan.validate(a)?.message ?? '', /^flags: must be a number$/)
    const b = LOAN_ROWS.loans(); b[19] = 'x'
    assert.match(FundingLoan.validate(b)?.message ?? '', /^rateReal: must be a number$/)
  })

  test('FundingCredit FLAGS and index 19 reject a string', () => {
    const a = CREDIT_ROWS.credits(); a[6] = 'x'
    assert.match(FundingCredit.validate(a)?.message ?? '', /^flags: must be a number$/)
    const b = CREDIT_ROWS.credits(); b[19] = 'x'
    assert.match(FundingCredit.validate(b)?.message ?? '', /^rateReal: must be a number$/)
  })

  test('FundingOffer FLAGS rejects a string and TYPE rejects a number', () => {
    const a = OFFER_ROWS.offers(); a[9] = 'x'
    assert.match(FundingOffer.validate(a)?.message ?? '', /^flags: must be a number$/)
    const b = OFFER_ROWS.offers(); b[6] = 1
    assert.match(FundingOffer.validate(b)?.message ?? '', /^type: must be a string$/)
  })
})
