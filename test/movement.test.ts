import assert from 'node:assert'
import { describe, test } from 'node:test'

import { Movement, MovementInfo } from '../dist/index.js'

/**
 * `auth/r/movements` is authenticated, so ROW is shaped per the field table of
 * docs.bitfinex.com/reference/rest-auth-movements, not recorded: the named
 * slots are 0-2, 5-6, 9, 12-13, 16-17 and 20-21; every other slot is a
 * placeholder and stays null.
 */
const ROW = (): unknown[] => {
  const r: unknown[] = Array.from({ length: 22 }, () => null)
  r[0] = 13105603; r[1] = 'XRP'; r[2] = 'RIPPLE'
  r[5] = 1569348774000; r[6] = 1569348774000
  r[9] = 'COMPLETED'
  r[12] = -9.5; r[13] = -0.0002
  r[16] = 'rDsbeomae4FXwgQTJp9Rs64Qg9vDiTCdBv'; r[17] = '2468013579'
  r[20] = '9A6E3C5B7D3F1E2A'; r[21] = 'rent'
  return r
}

describe('Movement: PAYMENT_ID', () => {
  test('decodes from index 17', () => {
    const m = Movement.unserialize(ROW()) as Record<string, unknown>
    assert.strictEqual(m.paymentId, '2468013579')
    assert.strictEqual(m.destinationAddress, 'rDsbeomae4FXwgQTJp9Rs64Qg9vDiTCdBv')
    assert.strictEqual(m.transactionId, '9A6E3C5B7D3F1E2A')
  })

  test('money fields stay plain numbers, sign kept', () => {
    const m = Movement.unserialize(ROW()) as Record<string, unknown>
    assert.strictEqual(m.amount, -9.5)
    assert.strictEqual(m.fees, -0.0002)
  })

  test('serialize() writes it back to index 17 and the row round-trips', () => {
    assert.deepStrictEqual(new Movement(ROW()).serialize(), ROW())
  })

  test('an object input serializes to the same row', () => {
    const obj = Movement.unserialize(ROW())
    assert.deepStrictEqual(new Movement(obj).serialize(), ROW())
  })

  test('validate accepts a row with a payment id, and one without', () => {
    assert.strictEqual(Movement.validate(ROW()), null)
    const noTag = ROW(); noTag[17] = null
    assert.strictEqual(Movement.validate(noTag), null)
  })

  test('validate accepts a movement with no note, as the doc examples send it', () => {
    const noNote = ROW(); noNote[21] = null
    assert.strictEqual(Movement.validate(noNote), null)
  })

  test('validate rejects a non-string payment id', () => {
    const bad = ROW(); bad[17] = 2468013579
    assert.match(String(Movement.validate(bad)), /paymentId: must be a string/)
  })
})

describe('Movement: validate accepts what the doc says Bitfinex sends', () => {
  test('AMOUNT and FEES quoted as decimal strings, passed through unchanged', () => {
    const row = ROW(); row[12] = '0.26300954'; row[13] = '-0.00135'
    assert.strictEqual(Movement.validate(row), null)
    const m = Movement.unserialize(row) as Record<string, unknown>
    assert.strictEqual(m.amount, '0.26300954')
    assert.strictEqual(m.fees, '-0.00135')
  })

  test('a small fee quoted with an exponent', () => {
    for (const v of ['4e-7', '-9.7e-7', '1E+3']) {
      const row = ROW(); row[13] = v
      assert.strictEqual(Movement.validate(row), null, v)
    }
  })

  test('a wire: no destination address and no transaction id', () => {
    const row = ROW(); row[16] = null; row[17] = null; row[20] = null
    assert.strictEqual(Movement.validate(row), null)
  })

  test('still rejects an amount that is not a number', () => {
    for (const v of ['', ' 1', 'abc', '1.', '.5', '1e', '1,000', 'Infinity', null, NaN, {}]) {
      const row = ROW(); row[12] = v
      assert.match(String(Movement.validate(row)), /amount: must be a number or a decimal string/)
    }
  })
})

/** The "Result" example of docs.bitfinex.com/reference/movement-info (read 2026-12-23). */
const WIRE = (): unknown[] => [
  24, 'EUR', 'WIRE', null, 'remark related to bank details',
  1677086074000, 1677086210000, null, null, 'COMPLETED', null, null,
  -29.5, -0.5, null, null, null, null, null, null, null, 'testing note',
  null, null, 0, 123, null, null, 'abcd-1234', 'COMPLETED',
  'finished withdrawal in platform', { router: 'my-router', meta: { foo: 'bar' } }
]

describe('MovementInfo', () => {
  test('the doc example validates and decodes', () => {
    assert.strictEqual(MovementInfo.validate(WIRE()), null)
    const m = MovementInfo.unserialize(WIRE()) as Record<string, unknown>
    assert.strictEqual(m.remark, 'remark related to bank details')
    assert.strictEqual(m.amount, -29.5)
    assert.strictEqual(m.bankRouterId, 123)
    assert.strictEqual(m.externalBankMovId, 'abcd-1234')
    assert.deepStrictEqual(m.externalBankAccInfo, { router: 'my-router', meta: { foo: 'bar' } })
  })

  // Assumed shape: the page has no crypto example
  test('a crypto movement with null bank fields validates', () => {
    const row: unknown[] = Array.from({ length: 32 }, () => null)
    ROW().forEach((v, i) => { row[i] = v })
    row[21] = null
    assert.strictEqual(MovementInfo.validate(row), null)
  })

  test('still rejects a wrong type in an optional slot', () => {
    for (const [i, v, msg] of [
      [16, 1, /destinationAddress: must be a string/],
      [24, '0', /bankFees: must be a number/],
      [31, 'x', /externalBankAccInfo: must be an object/],
      [31, [], /externalBankAccInfo: must be an object/]
    ] as const) {
      const row = WIRE(); row[i] = v
      assert.match(String(MovementInfo.validate(row)), msg)
    }
  })
})
