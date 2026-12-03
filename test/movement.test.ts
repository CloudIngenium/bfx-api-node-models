import assert from 'node:assert'
import { describe, test } from 'node:test'

import { Movement } from '../dist/index.js'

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
