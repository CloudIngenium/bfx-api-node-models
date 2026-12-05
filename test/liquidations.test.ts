import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { Liquidations } from '../dist/index.js'

/**
 * Audit 2026-10-28 (models-liquidation-price-09, models-validate-false-reject-06).
 * Upstream reference: bitfinexcom/bfx-api-node-models PR #59 (adds
 * liquidationPrice at index 11).
 *
 * The fixture holds the recorded inner rows; the live /liquidations/hist
 * response wraps each of them one level deeper, so `wire` rebuilds exactly
 * the shape the endpoint served: [[row], [row], ...].
 */
const f = JSON.parse(readFileSync(
  fileURLToPath(new URL('./fixtures/liquidations.json', import.meta.url)), 'utf8'
)) as { rows: Array<[string, unknown[]]> }
const rows = f.rows.map(([, row]) => row)
const wire = rows.map((row) => [row])

describe('Liquidations: liquidationPrice at index 11', () => {
  test('decodes LIQUIDATION_PRICE, including the recorded null', () => {
    const out = Liquidations.unserialize(rows) as Array<Record<string, unknown>>
    assert.deepEqual(out.map((r) => r.liquidationPrice), rows.map((r) => r[11]))
    assert.ok(out.some((r) => r.liquidationPrice === null), 'the fixture must carry a null index 11')
  })
})

describe('Liquidations: the [[row]] REST wrapping', () => {
  test('unserialize() of the live response yields one flat object per row', () => {
    const out = Liquidations.unserialize(wire) as Array<Record<string, unknown>>
    assert.equal(out.length, rows.length)
    out.forEach((r, i) => {
      assert.equal(Array.isArray(r), false)
      assert.equal(r.posId, rows[i][1])
      assert.equal(r.symbol, rows[i][4])
      assert.equal(r.liquidationPrice, rows[i][11])
    })
  })

  test('the constructor exposes the live response as a collection of rows', () => {
    const m = new Liquidations(wire) as unknown as Array<Record<string, unknown>> & { length: number }
    assert.equal(m.length, rows.length)
    assert.equal(m[0].posId, rows[0][1])
    assert.equal(m[0].amount, rows[0][5])
  })

  test('one wrapped element (what bfx-api-node-rest hands the constructor) decodes as one row', () => {
    const m = new Liquidations(wire[2]) as unknown as Record<string, unknown>
    assert.equal(m.posId, rows[2][1])
    assert.equal(m.liquidationPrice, null)
  })

  test('priceAcquired reads index 11 under the docs name, and is not a wire field (G83)', () => {
    const i = rows.findIndex((r) => typeof r[11] === 'number')
    assert.ok(i >= 0, 'the fixture must carry a numeric index 11')
    const m = new Liquidations(wire[i]) as unknown as Liquidations & Record<string, unknown>
    assert.equal(m.priceAcquired, rows[i][11])
    assert.equal(m.priceAcquired, m.liquidationPrice)

    const js = m.toJS() as Record<string, unknown>
    assert.equal(js.liquidationPrice, rows[i][11])
    assert.ok(!('priceAcquired' in js), 'toJS() must not carry the alias')
    assert.equal((m.serialize() as unknown[])[11], rows[i][11])

    const nul = new Liquidations(wire[2]) as unknown as Liquidations
    assert.equal(nul.priceAcquired, null)
    assert.equal(new Liquidations().priceAcquired, null)
  })

  test('priceAcquired is a two-way alias: object data and assignment set index 11 (G83)', () => {
    const fromDocsName = new Liquidations({ posId: 1, priceAcquired: 5 }) as unknown as Liquidations & Record<string, unknown>
    assert.equal(fromDocsName.liquidationPrice, 5)
    assert.equal((fromDocsName.serialize() as unknown[])[11], 5)

    fromDocsName.priceAcquired = 7
    assert.equal(fromDocsName.liquidationPrice, 7)
    assert.ok(!Object.keys(fromDocsName).includes('priceAcquired'), 'no own property shadows the alias')

    fromDocsName.priceAcquired = null
    assert.equal(fromDocsName.liquidationPrice, null)
  })

  test('an undefined priceAcquired never wipes liquidationPrice (G83)', () => {
    const spread = new Liquidations({ liquidationPrice: 9, priceAcquired: undefined }) as unknown as Liquidations & Record<string, unknown>
    assert.equal(spread.liquidationPrice, 9)
    assert.equal((spread.serialize() as unknown[])[11], 9)

    spread.priceAcquired = undefined as unknown as null
    assert.equal(spread.priceAcquired, 9)
  })

  test('a collection instance reads priceAcquired as null and its rows lack the key (G83)', () => {
    const col = new Liquidations(wire) as unknown as Liquidations & Array<Record<string, unknown>>
    assert.equal(col.priceAcquired, null)
    assert.ok(!('priceAcquired' in col[0]))
  })

  test('a single-row response [[[row]]] decodes as a one-row collection', () => {
    const out = Liquidations.unserialize([wire[0]]) as Array<Record<string, unknown>>
    assert.equal(out.length, 1)
    assert.equal(out[0].posId, rows[0][1])
  })
})

describe('Liquidations: validate() on the audited fields', () => {
  // The recorded rows are all tDOGEF0:USTF0, a derivative pair the old static
  // data/symbols.ts never listed; symbolValidator now checks format, so the
  // rows validate exactly as recorded.
  test('every recorded row validates unmodified, wrapped or not (0/1 flags, null liquidationPrice)', () => {
    assert.equal(Liquidations.validate(rows), null)
    assert.equal(Liquidations.validate(rows.map((r) => [r])), null)
  })

  test('a malformed symbol is still rejected, on symbol', () => {
    for (const row of rows) {
      const bad = [...row]; bad[4] = 'DOGEF0:USTF0'
      assert.match(String(Liquidations.validate(bad)), /^Error: symbol:/)
    }
  })

  test('a mixed collection of wrapped and bare rows decodes every row', () => {
    const out = Liquidations.unserialize([wire[0], rows[1]]) as Array<Record<string, unknown>>
    assert.equal(out[0].posId, rows[0][1])
    assert.equal(out[1].posId, rows[1][1])
  })

  test('isMatch / isMarketSold outside 0/1 are rejected', () => {
    const bad = [...rows[0]]; bad[8] = 2
    assert.match(String(Liquidations.validate(bad)), /^Error: isMatch:/)
    const bad2 = [...rows[0]]; bad2[9] = true
    assert.match(String(Liquidations.validate(bad2)), /^Error: isMarketSold:/)
  })

  test('a negative liquidationPrice is rejected', () => {
    const bad = [...rows[0]]; bad[11] = -1
    assert.match(String(Liquidations.validate(bad)), /^Error: liquidationPrice:/)
  })
})
