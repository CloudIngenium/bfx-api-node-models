import assert from 'node:assert'
import { inspect } from 'node:util'
import { describe, test } from 'node:test'

import { Order, Position } from '../dist/index.js'

/**
 * An order or position built by a client keeps a reference to it for
 * update()/cancel()/close(). A WSv2 client holds the API key, the secret and a
 * BigInt nonce, so printing the model must not reach the client: it used to
 * write the credentials, or throw on the BigInt.
 */
const SECRET = 'FAKE-SECRET-0123456789'
const makeClient = (): any => ({
  _authArgs: { apiSecret: SECRET },
  _lastAuthNonce: 1700000000000000n,
  cancelOrder: async ({ id }: { id: number }) => ({ cancelled: id }),
  closePosition: async ({ position_id }: { position_id: number }) => ({ closed: position_id })
})

for (const [name, build] of [
  ['Order', (data: unknown, client?: any): any => new Order(data, client)],
  ['Position', (data: unknown, client?: any): any => new Position(data, client)]
] as const) {
  describe(`${name}: the client is not printed`, () => {
    test('JSON.stringify, inspect, spread and Object.keys leave it out', () => {
      const model = build({ id: 7, symbol: 'tBTCUSD', amount: 1 }, makeClient())

      for (const text of [
        JSON.stringify(model),
        JSON.stringify({ ...model }),
        inspect(model, { depth: Infinity }),
        inspect([model], { depth: Infinity })
      ]) {
        assert.ok(!text.includes(SECRET))
        assert.ok(!text.includes('_apiInterface'))
        assert.ok(text.includes('tBTCUSD'))
      }
      assert.ok(!Object.keys(model).includes('_apiInterface'))
    })

    test('it stays readable, replaceable and hidden after a replacement', () => {
      const first = makeClient()
      const second = makeClient()
      const model = build({ id: 7, symbol: 'tBTCUSD' }, first)
      assert.strictEqual(model._apiInterface, first)

      model._apiInterface = second
      assert.strictEqual(model._apiInterface, second)
      assert.ok(!Object.keys(model).includes('_apiInterface'))
    })

    test('a copy of plain data that carries a client hides its own', () => {
      const stale = makeClient()
      const model = build({ id: 7, symbol: 'tBTCUSD', _apiInterface: stale })
      assert.strictEqual(model._apiInterface, undefined)
      assert.ok(!Object.keys(model).includes('_apiInterface'))
    })
  })
}

test('an order and a position still act through their client', async () => {
  const client = makeClient()
  assert.deepStrictEqual(await new Order({ id: 7 }, client).cancel(), { cancelled: 7 })
  assert.deepStrictEqual(await new Position({ id: 9 }, client).close(), { closed: 9 })
})

test('registerListeners keeps the client it is given hidden', () => {
  class WSv2 {
    onOrderNew (): void {}
    onOrderUpdate (): void {}
    onOrderClose (): void {}
  }
  const ws: any = new WSv2()
  const order: any = new Order({ id: 7, symbol: 'tBTCUSD' })
  order.registerListeners(ws)
  assert.strictEqual(order._apiInterface, ws)
  assert.ok(!Object.keys(order).includes('_apiInterface'))
})
