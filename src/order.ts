import { prepareAmount, preparePrice } from './util/precision.js'
import { splitTradingSymbol } from './util/split-trading-symbol.js'
import { defineHidden } from './util/define-hidden.js'

import { numberValidator } from './validators/number.js'
import { dateValidator } from './validators/date.js'
import { amountValidator } from './validators/amount.js'
import { stringValidator } from './validators/string.js'
import { boolValidator } from './validators/bool.js'
import { priceValidator } from './validators/price.js'
import { symbolValidator } from './validators/symbol.js'
import { nullable } from './validators/nullable.js'
import { Model } from './model.js'

const statuses = ['ACTIVE', 'EXECUTED', 'PARTIALLY FILLED', 'CANCELED']
const types = [
  'MARKET', 'EXCHANGE MARKET', 'LIMIT', 'EXCHANGE LIMIT', 'STOP',
  'EXCHANGE STOP', 'TRAILING STOP', 'EXCHANGE TRAILING STOP', 'FOK',
  'EXCHANGE FOK', 'STOP LIMIT', 'EXCHANGE STOP LIMIT', 'IOC', 'EXCHANGE IOC'
]

const boolFields = ['notify']
const fields = {
  id: 0,
  gid: 1,
  cid: 2,
  symbol: 3,
  mtsCreate: 4,
  mtsUpdate: 5,
  amount: 6,
  amountOrig: 7,
  type: 8,
  typePrev: 9,
  mtsTIF: 10,
  flags: 12,
  status: 13,
  price: 16,
  priceAvg: 17,
  priceTrailing: 18,
  priceAuxLimit: 19,
  notify: 23,
  hidden: 24,
  placedId: 25,
  routing: 28,
  meta: 31
}

let lastCID = Date.now()

// `+null === 0` and `+'' === 0`, so a bare `Number.isNaN(+x)` guard let null
// through as 0 (price "0.0000", lev 0, cid 0). Only a real finite number counts.
const isNum = (v: unknown): boolean =>
  v !== null && v !== undefined && v !== '' && Number.isFinite(+(v as number))

interface ApiInterface {
  updateOrder? (changes: Record<string, unknown>): Promise<unknown>
  submitOrder? (params: { order: Order }): Promise<unknown[]>
  cancelOrder? (params: { id: number }): Promise<unknown>
  onOrderNew? (data: Record<string, unknown>, cb: (order: unknown) => void): void
  onOrderUpdate? (data: Record<string, unknown>, cb: (order: unknown) => void): void
  onOrderClose? (data: Record<string, unknown>, cb: (order: unknown) => void): void
  removeListeners? (cbGID: string): void
  constructor: { name: string }
}

export class Order extends Model {
  id!: number
  gid!: number
  cid!: number
  symbol!: string
  mtsCreate!: number
  mtsUpdate!: number
  amount!: number
  amountOrig!: number
  type!: string
  typePrev!: string
  mtsTIF!: number
  flags!: number
  status!: string
  price!: number
  priceAvg!: number
  priceTrailing!: number
  priceAuxLimit!: number
  notify!: boolean
  hidden!: number
  placedId!: number
  routing!: string
  meta!: Record<string, unknown>
  /** Leverage the caller asked for (`lev` input of a new derivatives order). */
  _levInput!: number | null | undefined
  affiliateCode!: string
  tif!: string
  cidOCO!: number
  /**
   * The client the order was built with. Non-enumerable, so logging or
   * serializing an order never writes the client, which holds the API key and
   * secret.
   */
  _apiInterface?: ApiInterface
  _lastAmount!: number

  constructor (data: unknown = {}, apiInterface?: ApiInterface) {
    super({ data, fields, boolFields })

    if (!this.flags) this.flags = 0
    const d = data as Record<string, unknown>
    // A numeric `hidden` is the wire HIDDEN field (index 24, 0/1), which is
    // what unserialize() and toJS() hand back. When the same object carries
    // numeric `flags`, a wire 0 must not clear a HIDDEN bit those flags hold.
    // A numeric 1 is still applied: setHidden is idempotent when the bit is
    // already set, and `{ flags: 0, hidden: 1 }` asks for a hidden order. A
    // boolean `hidden` is a caller's explicit request and is always applied.
    const wireHidden = d.hidden === 0 && Number.isFinite(d.flags)
    if (d.hidden !== undefined && d.hidden !== null && !wireHidden) {
      this.setHidden(d.hidden as boolean)
    }
    if (d.visibleOnHit !== undefined) this.setVisibleOnHit(d.visibleOnHit as boolean)
    if (d.postonly !== undefined) this.setPostOnly(d.postonly as boolean)
    if (d.reduceonly !== undefined) this.setReduceOnly(d.reduceonly as boolean)
    if (d.oco !== undefined) {
      this.setOCO(d.oco as boolean, d.priceAuxLimit as number, d.cidOCO as number)
    }

    // Own property only: copying another Order must not turn its META-derived
    // lev into an explicit input (its `_levInput` is already copied above).
    if (Object.hasOwn(d, 'lev')) this.lev = d.lev as number
    // Re-applied after super(): Object.assign there may have run the setter
    // before `meta` was assigned, and `meta` then overwrote it. A null or
    // undefined input is "not given": it never clears a META flag.
    if (d.protectSelfMatch != null) {
      this.protectSelfMatch = d.protectSelfMatch as boolean
    }
    this.affiliateCode = d.affiliateCode as string
    defineHidden(this, '_apiInterface', apiInterface)

    this._onWSOrderNew = this._onWSOrderNew.bind(this)
    this._onWSOrderUpdate = this._onWSOrderUpdate.bind(this)
    this._onWSOrderClose = this._onWSOrderClose.bind(this)

    if (isNaN(this.amountOrig) && !isNaN(this.amount)) {
      this.amountOrig = this.amount
    }

    this._lastAmount = this.amount
  }

  /**
   * Leverage of a derivatives order, or null.
   *
   * An explicit `lev` input (constructor data or assignment) wins, so a new
   * order keeps sending exactly what the caller set. Otherwise it is read from
   * META (wire index 31) `$F33`, where Bitfinex reports the leverage an order
   * was placed with ("$F33 = Leverage (int)", rest-auth-retrieve-orders /
   * ws-auth-orders). It is not a wire field: serialize()/toJS() never carry
   * it, and a META-derived value is never re-sent as a `lev` input by
   * toNewOrderPacket()/toPreview() (META itself still rides in the packet's
   * `meta`).
   */
  get lev (): number | null {
    if (isNum(this._levInput)) return +(this._levInput as number)
    return Order.levFromMeta(this.meta)
  }

  set lev (v: number | null | undefined) {
    this._levInput = v
  }

  static levFromMeta (meta: unknown): number | null {
    const m = Order.parseMeta(meta)
    if (m === null) return null
    const v = m.$F33
    return isNum(v) ? +(v as number) : null
  }

  /**
   * Self-match protection: whether META carries `protect_selfmatch`.
   *
   * Bitfinex takes it in the new-order `meta` object ("meta:
   * {protect_selfmatch: 1}", rest-auth-submit-order): the exchange cancels
   * the submitted order rather than let it match one of the account's own
   * standing orders. It lives only in META, so this is a getter/setter over
   * it, not a wire field: serialize()/toJS() carry it inside `meta` and
   * nowhere else, and toNewOrderPacket() sends it through the packet's `meta`
   * object (META parsed from a JSON string when it arrives as one).
   *
   * Setting it truthy writes `protect_selfmatch: 1` into a copy of META (the
   * caller's object is never mutated); setting it false or 0 removes the key;
   * setting it null or undefined changes nothing. A constructor input
   * `protectSelfMatch` other than null/undefined is applied after `meta`, so
   * it wins.
   */
  get protectSelfMatch (): boolean {
    return Order.protectSelfMatchFromMeta(this.meta)
  }

  set protectSelfMatch (v: boolean | number | null | undefined) {
    if (v === null || v === undefined) return
    const on = v === true || (isNum(v) && +(v as number) !== 0)
    const current = Order.parseMeta(this.meta)
    if (on) {
      this.meta = { ...(current || {}), protect_selfmatch: 1 }
    } else if (current !== null && Object.hasOwn(current, 'protect_selfmatch')) {
      const { protect_selfmatch: _dropped, ...rest } = current
      this.meta = rest
    }
  }

  static protectSelfMatchFromMeta (meta: unknown): boolean {
    const m = Order.parseMeta(meta)
    if (m === null) return false
    const v = m.protect_selfmatch
    return v === true || (isNum(v) && +(v as number) !== 0)
  }

  /** META as an object: the wire value is an object or a JSON string. */
  static parseMeta (meta: unknown): Record<string, unknown> | null {
    let m = meta
    if (typeof m === 'string') {
      try { m = JSON.parse(m) } catch { return null }
    }
    if (m === null || typeof m !== 'object' || Array.isArray(m)) return null
    return m as Record<string, unknown>
  }

  static unserialize (data: unknown): Record<string, unknown> | Record<string, unknown>[] {
    return super.unserialize({ data, fields, boolFields })
  }

  toString (): string {
    const {
      type = '', symbol = '', amount, price, affiliateCode, priceAuxLimit,
      amountOrig, status, id, cid
    } = this

    const market = splitTradingSymbol(symbol).join('/')

    return [
      id && `(id: ${id})`,
      cid && `(cid: ${cid})`,
      type.toUpperCase(),
      'order on',
      market,
      status && `(${status})`,
      'for',
      prepareAmount(amount),
      (amountOrig !== amount) && `(${prepareAmount(amountOrig)})`,
      '@',
      /market/.test(type.toLowerCase()) ? 'MARKET' : preparePrice(price),
      this.isHidden() && 'hidden',
      this.isVisibleOnHit() && 'visible-on-hit',
      this.isPostOnly() && 'post-only',
      this.isReduceOnly() && 'reduce-only',
      this.isPositionClose() && 'pos-close',
      this.isOCO() && 'OCO',
      this.isOCO() && `(stop: ${priceAuxLimit})`,
      !this.includesVariableRates() && 'No VRR',
      affiliateCode && `[aff-code: ${affiliateCode}]`
    ].flat().filter(Boolean).join(' ')
  }

  isOCO (): boolean { return !!(this.flags & Order.flags.OCO) }
  isHidden (): boolean { return !!(this.flags & Order.flags.HIDDEN) }
  isVisibleOnHit (): boolean { return !!(this.isHidden() && this.meta && this.meta.make_visible) }
  isPostOnly (): boolean { return !!(this.flags & Order.flags.POSTONLY) }
  includesVariableRates (): boolean { return !(this.flags & Order.flags.NO_VR) }
  isPositionClose (): boolean { return !!(this.flags & Order.flags.POS_CLOSE) }
  isReduceOnly (): boolean { return !!(this.flags & Order.flags.REDUCE_ONLY) }

  setOCO (v: boolean, stopPrice = this.priceAuxLimit, cidOCO = this.cidOCO): number | undefined {
    if (v) {
      this.priceAuxLimit = stopPrice
      this.cidOCO = cidOCO
    }
    return this.modifyFlag(Order.flags.OCO, v)
  }

  setHidden (v: boolean): number | undefined {
    if (!v && this.meta) {
      delete this.meta.make_visible
    }
    return this.modifyFlag(Order.flags.HIDDEN, v)
  }

  setVisibleOnHit (v: boolean): Record<string, unknown> | undefined {
    if (!this.isHidden() || typeof v !== 'boolean') return
    this.meta = { ...(this.meta || {}), make_visible: +v }
    return this.meta
  }

  setPostOnly (v: boolean): number | undefined { return this.modifyFlag(Order.flags.POSTONLY, v) }
  setNoVariableRates (v: boolean): number | undefined { return this.modifyFlag(Order.flags.NO_VR, v) }
  setPositionClose (v: boolean): number | undefined { return this.modifyFlag(Order.flags.POS_CLOSE, v) }
  setReduceOnly (v: boolean): number | undefined { return this.modifyFlag(Order.flags.REDUCE_ONLY, v) }

  modifyFlag (flag: number, active: boolean): number | undefined {
    // Coerce: the 0/1 a decoded order carries must act like the boolean. The
    // guard below compared `!!(flags & flag) === 0`, which is never true, so a
    // numeric 0 subtracted a bit that was not set (flags -64, which reads as
    // OCO + reduce-only + pos-close + post-only) and a numeric 1 added a bit
    // that already was (64 -> 128, hidden lost).
    const on = !!active
    if (!!(this.flags & flag) === on) return
    this.flags += on ? flag : -flag
    return this.flags
  }

  async update (changes: Record<string, unknown> = {}, apiInterface = this._apiInterface): Promise<unknown> {
    if (!apiInterface) throw new Error('no ws client available')

    const keys = Object.keys(changes)
    const fieldKeys = Object.keys(this._fields)

    // A `for...of` loop, NOT `keys.forEach`: the delta guard below aborts the
    // update, and a callback cannot. Until 2026-09-27 it read
    // `return Promise.reject(...)` inside a forEach callback, whose return value
    // is discarded — so applying a delta to an order with no amount resolved
    // normally, forwarded the bad delta to the exchange anyway, and leaked an
    // unhandled rejection that terminates Node by default. Measured: update()
    // returned 'ok' while updateOrder() received `delta: "5.00000000"`.
    for (const k of keys) {
      if (k === 'id') continue
      if (fieldKeys.includes(k)) {
        (this as Record<string, unknown>)[k] = changes[k]
      } else if (k === 'price_trailing') {
        this.priceTrailing = Number(changes[k])
      } else if (k === 'price_oco_stop' || k === 'price_aux_limit') {
        this.priceAuxLimit = Number(changes[k])
      } else if (k === 'delta' && !Number.isNaN(+(changes[k] as number))) {
        if (Number.isNaN(+this.amount)) {
          throw new Error("can't apply delta to missing amount")
        }
        this.amount += Number(changes[k])
        this._lastAmount = this.amount
      }
    }

    changes.id = this.id
    if (changes.price) changes.price = preparePrice(changes.price as number)
    if (changes.amount) changes.amount = prepareAmount(changes.amount as number)
    if (changes.delta) changes.delta = prepareAmount(changes.delta as number)
    if (changes.price_aux_limit) changes.price_aux_limit = preparePrice(changes.price_aux_limit as number)
    if (changes.price_trailing) changes.price_trailing = preparePrice(changes.price_trailing as number)

    return apiInterface!.updateOrder!(changes)
  }

  toPreview (): Record<string, unknown> {
    const prev: Record<string, unknown> = {
      gid: this.gid, cid: this.cid, symbol: this.symbol,
      amount: this.amount, type: this.type, price: this.price,
      notify: this.notify, flags: this.flags
    }
    if (isNum(this._levInput)) prev.lev = +(this._levInput as number)
    return prev
  }

  registerListeners (apiInterface = this._apiInterface): void {
    if (!apiInterface || apiInterface.constructor.name !== 'WSv2') return
    const chanData: Record<string, unknown> = { symbol: this.symbol, cbGID: this.cbGID() }
    if (Number.isFinite(+this.id)) chanData.id = +this.id
    if (Number.isFinite(+this.gid)) chanData.gid = +this.gid
    if (Number.isFinite(+this.cid)) chanData.cid = +this.cid
    apiInterface.onOrderNew!(chanData, this._onWSOrderNew)
    apiInterface.onOrderUpdate!(chanData, this._onWSOrderUpdate)
    apiInterface.onOrderClose!(chanData, this._onWSOrderClose)
    this._apiInterface = apiInterface
  }

  removeListeners (apiInterface = this._apiInterface): void {
    if (apiInterface) apiInterface.removeListeners!(this.cbGID())
  }

  cbGID (): string { return `${this.gid}.${this.cid}` }

  async submit (apiInterface = this._apiInterface): Promise<this> {
    if (!apiInterface) throw new Error('no API interface provided')
    const orderArr = await apiInterface.submitOrder!({ order: this })
    Object.assign(this, Order.unserialize(orderArr as unknown))
    return this
  }

  async cancel (apiInterface = this._apiInterface): Promise<unknown> {
    if (!apiInterface) throw new Error('no API interface provided')
    if (!this.id) throw new Error('order has no ID')
    return apiInterface.cancelOrder!({ id: this.id })
  }

  async recreate (apiInterface = this._apiInterface): Promise<this> {
    if (!apiInterface) throw new Error('no API interface provided')
    if (!this.id) throw new Error('order has no ID')
    await this.cancel(apiInterface)
    this.id = null as unknown as number
    return this.submit(apiInterface)
  }

  updateFrom (order: Partial<Order> = {} as Order): void {
    const { id, gid, cid } = order
    if (
      ((this.id && (+id! !== +this.id)) && (this.cid && (+cid! !== +this.cid))) ||
      (this.gid && (+gid! !== +this.gid))
    ) {
      throw new Error('order IDs do not match, cannot update from order')
    }
    this.id = order.id!
    this.amount = order.amount!
    this.status = order.status!
    this.mtsUpdate = order.mtsUpdate!
    this.priceAvg = order.priceAvg!
  }

  getLastFillAmount (): number { return this._lastAmount - this.amount }
  resetFilledAmount (): void { this._lastAmount = this.amount }
  getBaseCurrency (): string { return splitTradingSymbol(this.symbol)[0] }
  getQuoteCurrency (): string { return splitTradingSymbol(this.symbol)[1] }
  getNotionalValue (): number { return Math.abs(this.amount * this.price) }

  isPartiallyFilled (): boolean {
    const a = Math.abs(this.amount)
    return a > 0 && a < Math.abs(this.amountOrig)
  }

  private _onWSOrderUpdate (order: unknown): void {
    Object.assign(this, Order.unserialize(order))
    this.emit('update', order, this)
  }

  private _onWSOrderClose (order: unknown): void {
    Object.assign(this, Order.unserialize(order))
    this.emit('update', order, this)
    this.emit('close', order, this)
  }

  private _onWSOrderNew (order: unknown): void {
    Object.assign(this, Order.unserialize(order))
    this.emit('update', order, this)
    this.emit('new', order, this)
  }

  toNewOrderPacket (): Record<string, unknown> {
    // META may be a JSON string (the wire form); spreading one would copy its
    // characters, so it is parsed first. Unparseable META sends as {}.
    const meta = { ...(Order.parseMeta(this.meta) || {}) }

    if (typeof this.affiliateCode === 'string' && this.affiliateCode.length > 0) {
      (meta as Record<string, unknown>).aff_code = this.affiliateCode
    }

    const data: Record<string, unknown> = {
      gid: this.gid,
      cid: isNum(this.cid) ? +this.cid : lastCID++,
      symbol: this.symbol,
      type: this.type,
      amount: prepareAmount(+this.amount),
      flags: this.flags || 0,
      meta,
      tif: this.tif
    }

    if (isNum(this.price)) data.price = preparePrice(+this.price)
    if (isNum(this._levInput)) data.lev = +(this._levInput as number)
    // A decoded wire order carries 0 in PRICE_TRAILING / PRICE_AUX_LIMIT when
    // the type does not use them; 0 is never a valid trailing distance or aux
    // price, so it is treated as unset rather than re-sent as "0.0000".
    if (isNum(this.priceTrailing) && +this.priceTrailing !== 0) {
      data.price_trailing = preparePrice(+this.priceTrailing)
    }
    if (isNum(this.priceAuxLimit) && +this.priceAuxLimit !== 0) {
      if (this.flags & Order.flags.OCO) {
        data.price_oco_stop = preparePrice(+this.priceAuxLimit)
        data.cid_oco = this.cidOCO
      } else {
        data.price_aux_limit = preparePrice(+this.priceAuxLimit)
      }
    }

    return data
  }

  static getBaseCurrency (arr: unknown[] = []): string {
    return splitTradingSymbol((arr[3] as string) || '')[0].toUpperCase()
  }

  static getQuoteCurrency (arr: unknown[] = []): string {
    return splitTradingSymbol((arr[3] as string) || '')[1].toUpperCase()
  }

  static validate (data: unknown): Error | null {
    return super.validate({
      // `boolFields` matters here exactly as it does in unserialize(): without
      // it, `notify` is validated as the raw 0/1 off the wire and every real
      // row fails. Order was the one model that declared boolFields and then
      // did not hand them to its own validator.
      data, fields, boolFields,
      validators: {
        symbol: symbolValidator,
        id: numberValidator,
        // Five fields carry `null` on a perfectly ordinary order, so they are
        // nullable rather than required (see validators/nullable.ts). Until
        // 2026-09-27 they used the bare validators inherited from upstream,
        // which made validate() reject the COMMON shape: `gid` is null unless
        // the order joined a group, `cid` unless this client placed it,
        // `typePrev` until something changes the type, `mtsTIF` unless a
        // time-in-force was set, and `placedId` unless another order placed
        // this one. Ungrouped orders are the overwhelming majority, so
        // `gid: null` alone failed nearly every real row -- the shape this
        // package's own sibling (bitfinex-api-node ws2-integration) uses to
        // model an order. Loosening only: nothing that validated before stops.
        gid: nullable(numberValidator),
        cid: nullable(dateValidator),
        typePrev: nullable((v: unknown) => stringValidator(v, Object.values(Order.type))),
        mtsTIF: nullable(dateValidator),
        mtsCreate: dateValidator, mtsUpdate: dateValidator,
        amount: amountValidator, amountOrig: amountValidator,
        type: (v: unknown) => stringValidator(v, Object.values(Order.type)),
        flags: numberValidator, status: stringValidator,
        price: priceValidator, priceAvg: priceValidator,
        priceTrailing: priceValidator, priceAuxLimit: priceValidator,
        notify: boolValidator,
        // `hidden` is declared `number` on this class and is NOT a boolField,
        // so nothing ever decodes it to a boolean -- the wire 0/1 arrives and
        // stays. Validating it as a bool contradicted its own declared type
        // and rejected every row that carried it.
        hidden: numberValidator,
        placedId: nullable(numberValidator)
      }
    })
  }

  static type: Record<string, string> = {}
  static status: Record<string, string> = {}
  static flags = {
    OCO: 2 ** 14,
    POSTONLY: 2 ** 12,
    HIDDEN: 2 ** 6,
    NO_VR: 2 ** 19,
    POS_CLOSE: 2 ** 9,
    REDUCE_ONLY: 2 ** 10
  }
}

for (const s of statuses) {
  Order.status[s] = s
  Order.status[s.split(' ').join('_')] = s
}

for (const t of types) {
  Order.type[t] = t
  Order.type[t.split(' ').join('_')] = t
}
