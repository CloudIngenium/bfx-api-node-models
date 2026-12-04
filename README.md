# @cloudingenium/bfx-api-node-models

TypeScript models for the Bitfinex API — CloudIngenium modernized fork.

> Forked from [bitfinexcom/bfx-api-node-models](https://github.com/bitfinexcom/bfx-api-node-models) and fully rewritten in TypeScript ESM (v10.0.0).

## Overview

Model classes for working with Bitfinex REST & WebSocket API data structures. Models can be initialized with array-format payloads as returned by the API, and serialized back to array format when needed.

Some models (e.g., `Order`, `OrderBook`) provide higher-level methods that operate on the underlying data.

All models provide `serialize()` and `unserialize()` methods, plus a `toJS()` helper for converting to plain objects.

## Models

Alert, AccountSummary, AuthPermission, BalanceInfo, Candle, ChangeLog, CoreSettings, Currency, FundingCredit, FundingInfo, FundingLoan, FundingOffer, FundingTicker, FundingTickerHist, FundingTrade, Invoice, LedgerEntry, Liquidations, Login, MarginInfo, Model (base), Movement, MovementInfo, Notification, Order, OrderBook, Position, PublicTrade, StatusMessagesDeriv, SymbolDetails, Trade, TradingTicker, TradingTickerHist, TransactionFee, UserInfo, Wallet, WalletHist, WeightedAverages

## Installation

```bash
npm install @cloudingenium/bfx-api-node-models
```

## Usage

```typescript
import { Order } from '@cloudingenium/bfx-api-node-models'

const o = new Order({
  cid: Date.now(),
  symbol: 'tBTCUSD',
  price: 7000.0,
  amount: -0.02,
  type: Order.type.EXCHANGE_LIMIT,
})

// Generate an API-compatible new order packet
console.log(o.toNewOrderPacket())
```

### Position calculated fields can be `null`

`Position.pl`, `plPerc`, `liquidationPrice` and `leverage` are `number | null`.
Bitfinex sends `null` when "the newly calculated value is not yet available"
(typically the position update right after a fill), and the REST positions
snapshot/audit endpoints always send those slots as `null`. `null` means
**unknown, not zero**: summing it as 0 erases the position's P/L. The model
never coerces it. `validate()` accepts `null` in these four fields, and,
because the check is `nullable`, an absent field passes too. To keep the last
known reading until the next calculated frame, opt in per update (single
positions only: it throws on a collection, so build one `Position` per row):

```typescript
import { Position } from '@cloudingenium/bfx-api-node-models'

const next = new Position(frame)
const carried = next.carryForwardCalcFields(previousBySymbol.get(next.symbol))
// Store `next` as the new previous. `carried` names only this frame's fills:
// to know whether a field is still stale, track those names across frames
// until a calculated value replaces them.
previousBySymbol.set(next.symbol, next)
```

## Development

```bash
npm ci          # Install dependencies
npm run build   # Compile TypeScript
npm test        # Build + run tests with coverage
npm run lint    # oxlint
```

Requires Node.js >= 26.0.0 and TypeScript ~7.0.

## License

MIT
