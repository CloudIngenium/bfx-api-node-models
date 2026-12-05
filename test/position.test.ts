import assert from 'node:assert'
import { describe, test } from 'node:test'

import { Position, Order, POSITION_CALC_FIELDS } from '../dist/index.js'

/**
 * Positions were at 50% function coverage. The half that was not covered is
 * the half that acts: claiming, closing, and building the order that flattens
 * the position. `orderToClose()` in particular has to invert the sign and set
 * two flags -- get either wrong and it opens exposure instead of closing it.
 */
const ROW = (): unknown[] => {
  const r: unknown[] = []
  r[0] = 'tBTCUSD'; r[1] = 'ACTIVE'; r[2] = 1.5; r[3] = 20000; r[4] = 0
  r[5] = 0; r[6] = 150; r[7] = 0.5; r[8] = 15000; r[9] = 3.3
  r[11] = 777; r[12] = 1600000000000; r[13] = 1600000000000
  r[15] = 0; r[17] = 5000; r[18] = 1000
  return r
}

/**
 * The docs' own example rows, verbatim (docs.bitfinex.com: ws-auth-positions,
 * rest-auth-positions, -snap, -audit, -hist): MARGIN_FUNDING_TYPE and TYPE are
 * Int, and the rows carry null placeholders at 12/13/15/17/18/19 (G50).
 */
const DOCS_META = { reason: 'TRADE', order_id: 1, liq_stage: null, trade_price: '153.71', trade_amount: '0.2' }
const DOCS_ROWS: Record<string, () => unknown[]> = {
  ps: () => ['tETHUST', 'ACTIVE', 0.2, 153.71, 0, 0, null, null, null, null, null, 142420429, null, null, null, 0, null, 0, null, DOCS_META],
  pu: () => ['tETHUST', 'ACTIVE', 0.2, 153.71, 0, 0, -0.07, -0.05, 67.5, 1.4, null, 142420429, null, null, null, 0, null, 0, 0, DOCS_META],
  positions: () => ['tBTCUSD', 'ACTIVE', 0.0195, 8565.02, 0, 0, -0.33, -0.0003, 7045.8, 3.06, null, 142355652, 1574002216000, 1574002216000, null, 0, null, 0, 0, DOCS_META],
  snap: () => ['tETHUSD', 'ACTIVE', -0.2, 167.01, 0, 0, null, null, null, null, null, 142661142, 1579552390000, 1579552390000, null, null, null, null, null, null],
  audit: () => ['tETHUSD', 'ACTIVE', 0.9682, 182.76, 0, 0, null, null, null, null, null, 142358085, 1574088504000, 1574088504000, null, null, null, 0, null, DOCS_META],
  hist: () => ['tBTCUSD', 'CLOSED', 0, 8639.5, 0, 0, null, null, null, null, null, 142355652, 1574002216000, 1574003099000, null, null, null, null, null, null]
}
const DOCS_PS_ROW = DOCS_ROWS.ps

describe('Position: validate() accepts the rows Bitfinex sends (G50)', () => {
  for (const [name, row] of Object.entries(DOCS_ROWS)) {
    test(`the docs ${name} row: raw, unserialized and as an instance`, () => {
      assert.strictEqual(Position.validate(row()), null, 'raw')
      assert.strictEqual(Position.validate(Position.unserialize(row())), null, 'unserialize')
      assert.strictEqual(Position.validate(new Position(row())), null, 'instance')
    })
  }

  test('snapshot/history rows decode META as null (typed nullable)', () => {
    assert.strictEqual(new Position(DOCS_ROWS.snap()).meta, null)
    assert.strictEqual(new Position(DOCS_ROWS.hist()).meta, null)
  })

  test('MARGIN_FUNDING_TYPE and TYPE reject a string', () => {
    const a = ROW(); a[5] = 'USD'
    assert.match(Position.validate(a)?.message ?? '', /^marginFundingType:/)
    const b = ROW(); b[15] = 'MARGIN'
    assert.match(Position.validate(b)?.message ?? '', /^type:/)
  })

  test('the Int fields decode as numbers', () => {
    const p = new Position(DOCS_PS_ROW())
    assert.strictEqual(p.marginFundingType, 0)
    assert.strictEqual(p.type, 0)
    assert.strictEqual(p.mtsCreate, null)
  })
})

describe('Position: decoding', () => {
  test('unserialize skips the placeholder slots and names the rest', () => {
    const p = Position.unserialize(ROW()) as Record<string, unknown>
    assert.strictEqual(p.symbol, 'tBTCUSD')
    assert.strictEqual(p.id, 777)
    assert.strictEqual(p.leverage, 3.3)
    assert.strictEqual(p.collateralMin, 1000)
  })

  test('validate accepts a well-formed row', () => {
    assert.strictEqual(Position.validate(ROW()), null)
  })

  test('validate rejects an untraded symbol', () => {
    const bad = ROW(); bad[0] = 'tNOPENOPE'
    assert.ok(Position.validate(bad) instanceof Error)
  })

  test('the status table is exposed', () => {
    assert.deepStrictEqual(
      { a: Position.status.ACTIVE, c: Position.status.CLOSED }, { a: 'ACTIVE', c: 'CLOSED' })
  })
})

describe('Position: orderToClose()', () => {
  test('a long is closed by a short market order', () => {
    const o = new Position(ROW()).orderToClose()
    assert.strictEqual(o.symbol, 'tBTCUSD')
    assert.strictEqual(o.type, Order.type.MARKET)
    assert.strictEqual(o.amount, -1.5, 'did not invert the sign: this would ADD exposure')
  })

  test('a short is closed by a long', () => {
    const row = ROW(); row[2] = -2
    assert.strictEqual(new Position(row).orderToClose().amount, 2)
  })

  test('the closing order is both reduce-only and position-close', () => {
    const o = new Position(ROW()).orderToClose()
    assert.strictEqual(o.isReduceOnly(), true)
    assert.strictEqual(o.isPositionClose(), true)
    assert.strictEqual(o.isOCO(), false)
  })
})

describe('Position: claim and close', () => {
  test('both refuse an interface that is not a RESTv2', async () => {
    const p = new Position(ROW())
    await assert.rejects(() => p.claim(), /only supported on RESTv2/)
    await assert.rejects(() => p.close(), /only supported on RESTv2/)
    await assert.rejects(() => p.claim({} as never), /only supported on RESTv2/)
  })

  test('claim sends the position id and applies the response', async () => {
    const seen: unknown[] = []
    const updated = ROW(); updated[1] = 'CLOSED'; updated[2] = 0
    const api = { claimPosition: async (a: unknown) => { seen.push(a); return updated } }
    const p = new Position(ROW(), api)
    assert.strictEqual(await p.claim(), p)
    assert.deepStrictEqual(seen, [{ id: 777 }])
    assert.strictEqual(p.status, 'CLOSED')
    assert.strictEqual(p.amount, 0)
  })

  test('close sends the id under the snake_case key the REST API expects', async () => {
    const seen: unknown[] = []
    const api = { closePosition: async (a: unknown) => { seen.push(a); return 'ok' } }
    assert.strictEqual(await new Position(ROW(), api).close(), 'ok')
    assert.deepStrictEqual(seen, [{ position_id: 777 }])
  })

  test('an interface passed at call time overrides the constructor one', async () => {
    const seen: string[] = []
    const ctor = { closePosition: async () => { seen.push('ctor'); return 1 } }
    const arg = { closePosition: async () => { seen.push('arg'); return 2 } }
    await new Position(ROW(), ctor).close(arg)
    assert.deepStrictEqual(seen, ['arg'])
  })
})

/**
 * G44: Bitfinex sends PL, PL_PERC, PRICE_LIQ and LEVERAGE as `null` when "the
 * newly calculated value is not yet available" (ws-auth-positions), and as
 * placeholders on the REST snapshot/audit endpoints. null means UNKNOWN: a
 * consumer that read it as 0 erased ~$140-210k of P/L and raised 29 false hard
 * breaches. Nothing in the model may turn it into 0 or NaN.
 */
const NULL_CALC_ROW = (): unknown[] => {
  const r = ROW(); r[6] = null; r[7] = null; r[8] = null; r[9] = null
  return r
}

describe('Position: calculated fields not yet available (null)', () => {
  test('POSITION_CALC_FIELDS names exactly the four documented-nullable fields', () => {
    assert.deepStrictEqual([...POSITION_CALC_FIELDS], ['pl', 'plPerc', 'liquidationPrice', 'leverage'])
  })

  test('null survives unserialize, the constructor, serialize and toJS', () => {
    const decoded = Position.unserialize(NULL_CALC_ROW()) as Record<string, unknown>
    const p = new Position(NULL_CALC_ROW())
    const wire = p.serialize()
    const js = p.toJS() as Record<string, unknown>
    for (const [key, slot] of [['pl', 6], ['plPerc', 7], ['liquidationPrice', 8], ['leverage', 9]] as const) {
      assert.strictEqual(decoded[key], null, `unserialize ${key}`)
      assert.strictEqual(p[key], null, `constructor ${key}`)
      assert.strictEqual(wire[slot], null, `serialize slot ${slot}`)
      assert.strictEqual(js[key], null, `toJS ${key}`)
    }
  })

  test('numeric calculated fields are unchanged through the round trip', () => {
    const wire = new Position(ROW()).serialize()
    assert.deepStrictEqual(wire.slice(6, 10), [150, 0.5, 15000, 3.3])
  })

  // Slots 6-9 only; the Int slots and null placeholders are G50's tests above.
  test('validate accepts null in slots 6-9', () => {
    assert.strictEqual(Position.validate(NULL_CALC_ROW()), null)
    assert.strictEqual(Position.validate(Position.unserialize(NULL_CALC_ROW())), null)
  })

  test('validate still rejects a present-but-wrong calculated field', () => {
    for (const slot of [6, 7, 8, 9]) {
      const bad = ROW(); bad[slot] = 'oops'
      assert.ok(Position.validate(bad) instanceof Error, `slot ${slot} accepted a string`)
      const nan = ROW(); nan[slot] = Number.NaN
      assert.ok(Position.validate(nan) instanceof Error, `slot ${slot} accepted NaN`)
    }
  })

  test('toString renders an unavailable pl / liq as n/a, never as zero', () => {
    const s = new Position(NULL_CALC_ROW()).toString()
    assert.ok(s.includes('pl n/a'), s)
    assert.ok(s.includes('liq n/a'), s)
    assert.ok(!/pl 0\.0+\b/.test(s), `null pl rendered as zero: ${s}`)
  })

  test('carryForwardCalcFields fills only the null fields from the previous reading', () => {
    const p = new Position(NULL_CALC_ROW())
    const before = new Position(ROW())
    p.pl = 99 // a fresh value must win over the previous one
    const carried = p.carryForwardCalcFields(before)
    assert.deepStrictEqual(carried, ['plPerc', 'liquidationPrice', 'leverage'])
    assert.deepStrictEqual([p.pl, p.plPerc, p.liquidationPrice, p.leverage], [99, 0.5, 15000, 3.3])
  })

  test('carryForwardCalcFields never invents a value', () => {
    const p = new Position(NULL_CALC_ROW())
    assert.deepStrictEqual(p.carryForwardCalcFields(undefined), [])
    assert.deepStrictEqual(p.carryForwardCalcFields(null), [])
    assert.deepStrictEqual(p.carryForwardCalcFields({ pl: null, leverage: 2 }), ['leverage'])
    assert.strictEqual(p.pl, null)
    assert.strictEqual(p.plPerc, null)
    assert.strictEqual(p.leverage, 2)
  })

  test('carryForwardCalcFields also fills fields absent from an object payload', () => {
    const p = new Position({ symbol: 'tBTCUSD', amount: 1 })
    assert.deepStrictEqual(p.carryForwardCalcFields({ pl: 5, plPerc: 1, liquidationPrice: 2, leverage: 3 }),
      ['pl', 'plPerc', 'liquidationPrice', 'leverage'])
    assert.strictEqual(p.pl, 5)
  })

  test('carryForwardCalcFields never carries NaN or Infinity', () => {
    const p = new Position(NULL_CALC_ROW())
    assert.deepStrictEqual(p.carryForwardCalcFields({
      pl: Number.NaN, plPerc: Number.POSITIVE_INFINITY, liquidationPrice: Number.NEGATIVE_INFINITY, leverage: 4
    }), ['leverage'])
    assert.deepStrictEqual([p.pl, p.plPerc, p.liquidationPrice], [null, null, null])
  })

  test('carryForwardCalcFields refuses a collection (the ps snapshot shape)', () => {
    const ps = new Position([NULL_CALC_ROW(), NULL_CALC_ROW()])
    assert.strictEqual(ps.length, 2)
    assert.throws(() => ps.carryForwardCalcFields(new Position(ROW())), /single positions only/)
    assert.strictEqual(ps.pl, undefined, 'wrote onto the collection wrapper')
  })
})

describe('Position: rendering', () => {
  test('toString names the market, size, base price, pl and liquidation', () => {
    const s = new Position(ROW()).toString()
    for (const part of ['(id: 777)', 'BTC/USD', '(ACTIVE)', '1.50000000',
      'base price 20000', 'pl', '150.00000000', 'liq', '15000']) {
      assert.ok(s.includes(part), `toString() omitted ${part}: ${s}`)
    }
  })

  test('toString names a derivative pair at its colon (G80)', () => {
    const r = ROW()
    r[0] = 'tBTCF0:USTF0'
    const s = new Position(r).toString()
    assert.ok(s.includes('BTCF0/USTF0'), s)
  })
})
