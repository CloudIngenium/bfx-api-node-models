import { prepareAmount, preparePrice } from './util/precision.js'
import { splitTradingSymbol } from './util/split-trading-symbol.js'
import { defineHidden } from './util/define-hidden.js'

import { numberValidator } from './validators/number.js'
import { symbolValidator } from './validators/symbol.js'
import { stringValidator } from './validators/string.js'
import { amountValidator } from './validators/amount.js'
import { priceValidator } from './validators/price.js'
import { dateValidator } from './validators/date.js'
import { nullable } from './validators/nullable.js'
import { Model } from './model.js'
import { Order } from './order.js'

const statuses = ['ACTIVE', 'CLOSED']
const fields = {
  symbol: 0, status: 1, amount: 2, basePrice: 3, marginFunding: 4,
  marginFundingType: 5, pl: 6, plPerc: 7, liquidationPrice: 8, leverage: 9,
  id: 11, mtsCreate: 12, mtsUpdate: 13, type: 15, collateral: 17,
  collateralMin: 18, meta: 19
}

/**
 * The calculated fields Bitfinex may send as `null` (wire slots 6–9: PL,
 * PL_PERC, PRICE_LIQ, LEVERAGE).
 *
 * docs.bitfinex.com/reference/ws-auth-positions: "If the value is equal to
 * 'null' this means that the newly calculated value is not yet available" —
 * typically the `pu` right after a fill. The REST positions snapshot and audit
 * endpoints send these slots as placeholders (always `null`). `null` here
 * means UNKNOWN, never zero: reading it as 0 once erased ~$140–210k of P/L in
 * a consumer's risk equity and fabricated 29 hard breaches (2026-09-23..25).
 */
export const POSITION_CALC_FIELDS = ['pl', 'plPerc', 'liquidationPrice', 'leverage'] as const
export type PositionCalcField = typeof POSITION_CALC_FIELDS[number]
export type PositionCalcValues = { [K in PositionCalcField]?: number | null }

/** Renders a calculated field without turning "not yet available" into 0. */
const UNAVAILABLE = 'n/a'

interface PositionApiInterface {
  claimPosition? (params: { id: number }): Promise<unknown[]>
  closePosition? (params: { position_id: number }): Promise<unknown>
}

export class Position extends Model {
  id!: number
  symbol!: string
  status!: string
  amount!: number
  basePrice!: number
  marginFunding!: number
  /** Int on the wire: 0 = daily, 1 = term (docs: ws-auth-positions). */
  marginFundingType!: number
  /** `null` = the newly calculated value is not yet available (not zero). */
  pl!: number | null
  /** `null` = the newly calculated value is not yet available (not zero). */
  plPerc!: number | null
  /** `null` = the newly calculated value is not yet available (not zero). */
  liquidationPrice!: number | null
  /** `null` = the newly calculated value is not yet available (not zero). */
  leverage!: number | null
  // The fields below are null on snapshot (`ps`) and audit/snapshot REST rows
  // (docs: ws-auth-positions examples, rest-auth-positions-snap).
  mtsCreate!: number | null
  mtsUpdate!: number | null
  /** Int on the wire: 0 = margin, 1 = derivatives position. */
  type!: number | null
  collateral!: number | null
  collateralMin!: number | null
  /**
   * "JSON str" in the REST docs: an object on most rows, `null` on
   * snapshot/history rows, a JSON string on position-claim.
   */
  meta!: Record<string, unknown> | string | null
  price!: number
  /**
   * The client the position was built with. Non-enumerable, so logging or
   * serializing a position never writes the client, which holds the API key
   * and secret.
   */
  _apiInterface?: PositionApiInterface

  constructor (data: unknown = {}, apiInterface?: PositionApiInterface) {
    super({ data, fields })
    defineHidden(this, '_apiInterface', apiInterface)
  }

  static unserialize (data: unknown): Record<string, unknown> | Record<string, unknown>[] {
    return super.unserialize({ data, fields })
  }

  async claim (apiInterface = this._apiInterface): Promise<this> {
    if (!apiInterface?.claimPosition) throw new Error('claim position only supported on RESTv2')
    const positionArray = await apiInterface.claimPosition({ id: this.id })
    Object.assign(this, Position.unserialize(positionArray))
    return this
  }

  async close (apiInterface = this._apiInterface): Promise<unknown> {
    if (!apiInterface?.closePosition) throw new Error('close position only supported on RESTv2')
    return apiInterface.closePosition({ position_id: this.id })
  }

  /**
   * Opt-in: fill each calculated field that is `null`/absent on this
   * position with `previous`'s value for it, when that value is a finite
   * number (NaN / Infinity are never carried).
   * Bitfinex sends the fresh value seconds later; until then the last known
   * one is the honest reading. Returns the names of the fields it carried, so
   * the caller can mark the reading as stale. Never invents a value: a field
   * with no previous number stays `null`. The caller owns matching `previous`
   * to the same position (symbol / id).
   *
   * Single positions only: a Position built from a collection (the `ps`
   * snapshot shape, `new Position([row, row])`) throws, because the fields
   * live on the rows, not on the wrapper. Carry forward per row instead.
   */
  carryForwardCalcFields (previous: PositionCalcValues | null | undefined): PositionCalcField[] {
    if (this._collection) {
      throw new Error('carryForwardCalcFields supports single positions only, not a collection: construct one Position per row')
    }
    const carried: PositionCalcField[] = []
    if (!previous) return carried
    for (const key of POSITION_CALC_FIELDS) {
      const prev = previous[key]
      if (this[key] == null && typeof prev === 'number' && Number.isFinite(prev)) {
        this[key] = prev
        carried.push(key)
      }
    }
    return carried
  }

  orderToClose (apiInterface?: unknown): Order {
    const { symbol, amount } = this
    return new Order({
      symbol,
      type: Order.type.MARKET,
      amount: +amount * -1,
      flags: Order.flags.REDUCE_ONLY | Order.flags.POS_CLOSE
    }, apiInterface as never)
  }

  toString (): string {
    const { symbol = '', amount, price, status, id, basePrice, marginFunding, pl, liquidationPrice } = this
    const market = splitTradingSymbol(symbol).join('/')

    return [
      id && `(id: ${id})`,
      'position on', market,
      status && `(${status})`,
      'for', prepareAmount(amount),
      '@', preparePrice(price),
      `(base price ${preparePrice(basePrice)})`,
      // prepareAmount(null) renders "0.00000000": a calculated field that is
      // not yet available must not print as a zero P/L or a zero liq price.
      'pl', pl == null ? UNAVAILABLE : prepareAmount(pl),
      'liq', liquidationPrice == null ? UNAVAILABLE : preparePrice(liquidationPrice),
      `[funding ${prepareAmount(marginFunding)}]`
    ].filter(Boolean).join(' ')
  }

  static validate (data: unknown): Error | null {
    return super.validate({
      data, fields,
      validators: {
        symbol: symbolValidator, status: stringValidator, amount: amountValidator,
        basePrice: priceValidator, marginFunding: numberValidator,
        // The calculated fields are documented-nullable (POSITION_CALC_FIELDS).
        marginFundingType: numberValidator,
        pl: nullable(numberValidator), plPerc: nullable(numberValidator),
        liquidationPrice: nullable(numberValidator), leverage: nullable(numberValidator),
        id: numberValidator,
        // Int-typed and null-placeholder slots as Bitfinex sends them (G50):
        // the docs' `ps`/`pu` examples carry null at 12/13/18, snap/hist rows
        // at 15/17/18. (dateValidator already let null through; nullable()
        // states it and also accepts an absent slot.)
        mtsCreate: nullable(dateValidator), mtsUpdate: nullable(dateValidator),
        type: nullable(numberValidator),
        collateral: nullable(numberValidator), collateralMin: nullable(numberValidator)
      }
    })
  }

  static status: Record<string, string> = {}
}

for (const s of statuses) Position.status[s] = s
