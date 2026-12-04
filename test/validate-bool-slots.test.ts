import assert from 'node:assert'
import { describe, test } from 'node:test'

import { FundingOffer, Order, Trade } from '../dist/index.js'

/**
 * G61: validate() decodes a bool slot as unserialize() does (1 → true,
 * 0/null → false) and keeps a value that is already a boolean. Any other wire
 * value must reach `boolValidator` unchanged and be rejected; folding it into
 * `false` would make every bool validator accept anything.
 */

// The docs' rest-auth-funding-offers example row (see funding-docs-rows.test.ts).
const offerRow = (): unknown[] => [652606505, 'fETH', 1574000611000, 1574000611000, 0.29797676, 0.29797676, 'LIMIT', null, null, 0, 'ACTIVE', null, null, null, 0.0002, 2, 0, null, null, 0, null]
const OFFER_HIDDEN = 17

// An ordinary ungrouped order (see order.test.ts); NOTIFY is index 23.
const orderRow = (): unknown[] => {
  const row: unknown[] = []
  row[0] = 1; row[1] = null; row[2] = null; row[3] = 'tBTCUSD'
  row[4] = 1600000000000; row[5] = 1600000000000
  row[6] = 1; row[7] = 1; row[8] = 'LIMIT'; row[9] = null; row[10] = null
  row[12] = 0; row[13] = 'ACTIVE'
  row[16] = 21000; row[17] = 0; row[18] = 0; row[19] = 0
  row[23] = 0; row[24] = 0; row[25] = null
  return row
}
const ORDER_NOTIFY = 23

const BAD_WIRE: Array<[string, unknown]> = [
  ["the string 'x'", 'x'],
  ['the number 2', 2],
  ["the string '1'", '1'],
  ['an object', {}]
]

describe('FundingOffer.validate(): the HIDDEN bool slot (G61)', () => {
  for (const [label, bad] of BAD_WIRE) {
    test(`rejects ${label} on the wire`, () => {
      const row = offerRow(); row[OFFER_HIDDEN] = bad
      assert.match(FundingOffer.validate(row)?.message ?? '', /^hidden: must be a bool$/)
    })
  }

  for (const ok of [0, 1, null]) {
    test(`accepts ${String(ok)} on the wire`, () => {
      const row = offerRow(); row[OFFER_HIDDEN] = ok
      assert.strictEqual(FundingOffer.validate(row), null)
    })
  }

  test('accepts an instance whose hidden is true', () => {
    const row = offerRow(); row[OFFER_HIDDEN] = 1
    const offer = new FundingOffer(row) as unknown as { hidden: unknown }
    assert.strictEqual(offer.hidden, true)
    assert.strictEqual(FundingOffer.validate(offer), null)
  })

  test('accepts an unserialized object holding true or false', () => {
    for (const wire of [1, 0]) {
      const row = offerRow(); row[OFFER_HIDDEN] = wire
      const obj = FundingOffer.unserialize(row) as Record<string, unknown>
      assert.strictEqual(obj.hidden, wire === 1)
      assert.strictEqual(FundingOffer.validate(obj), null)
    }
  })

  test('rejects an object whose hidden is not a boolean', () => {
    const obj = FundingOffer.unserialize(offerRow()) as Record<string, unknown>
    obj.hidden = 'yes'
    assert.match(FundingOffer.validate(obj)?.message ?? '', /^hidden: must be a bool$/)
  })
})

describe('Order.validate(): the NOTIFY bool slot (G61)', () => {
  for (const [label, bad] of BAD_WIRE) {
    test(`rejects ${label} on the wire`, () => {
      const row = orderRow(); row[ORDER_NOTIFY] = bad
      assert.match(Order.validate(row)?.message ?? '', /^notify: must be a bool$/)
    })
  }

  for (const ok of [0, 1, null]) {
    test(`accepts ${String(ok)} on the wire`, () => {
      const row = orderRow(); row[ORDER_NOTIFY] = ok
      assert.strictEqual(Order.validate(row), null)
    })
  }

  test('accepts an unserialized object holding true or false', () => {
    for (const wire of [1, 0]) {
      const row = orderRow(); row[ORDER_NOTIFY] = wire
      const obj = Order.unserialize(row) as Record<string, unknown>
      assert.strictEqual(obj.notify, wire === 1)
      assert.strictEqual(Order.validate(obj), null)
    }
  })

  test('accepts an instance whose notify is true', () => {
    const row = orderRow(); row[ORDER_NOTIFY] = 1
    const order = new Order(row) as unknown as { notify: unknown }
    assert.strictEqual(order.notify, true)
    assert.strictEqual(Order.validate(order), null)
  })

  test('still rejects -1, which only Trade MAKER documents as false', () => {
    const row = orderRow(); row[ORDER_NOTIFY] = -1
    assert.match(String(Order.validate(row)), /^Error: notify: must be a bool$/)
  })
})

// The row shape of trade.test.ts; MAKER is index 8: "1 if true, -1 if false"
// (docs: rest-auth-trades, ws-auth-trades).
const tradeRow = (maker: unknown): unknown[] => [
  402088407, 'tBTCUSD', 1793200000000, 1185815098, 0.01, 80000,
  'EXCHANGE LIMIT', 80000, maker, -0.16, 'USD', null
]

describe('Trade.validate(): the MAKER bool slot (G61)', () => {
  test('accepts a taker row (maker -1) and a maker row (maker 1)', () => {
    assert.strictEqual(Trade.validate(tradeRow(-1)), null)
    assert.strictEqual(Trade.validate(tradeRow(1)), null)
  })

  test('accepts a taker row inside a collection', () => {
    assert.strictEqual(Trade.validate([tradeRow(1), tradeRow(-1)]), null)
  })

  test('accepts an instance and an unserialized object of a taker row', () => {
    const t = new Trade(tradeRow(-1)) as unknown as { maker: unknown }
    assert.strictEqual(t.maker, false)
    assert.strictEqual(Trade.validate(t), null)
    assert.strictEqual(Trade.validate(Trade.unserialize(tradeRow(-1))), null)
  })

  for (const [label, bad] of BAD_WIRE) {
    test(`rejects ${label} on the wire`, () => {
      assert.match(String(Trade.validate(tradeRow(bad))), /^Error: maker: must be a bool$/)
    })
  }
})
