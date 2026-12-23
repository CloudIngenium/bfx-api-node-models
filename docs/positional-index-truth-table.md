# Bitfinex positional-array index truth table

> Normative reference for `@cloudingenium/bfx-api-node-models`. Per
> `docs/design/positional-decoder-adoption.md` §2.2: this table **is the
> review artifact** for every PR that adopts this library as a Bitfinex
> decoder (PR-1 through PR-5). It is cross-checked against the official
> Bitfinex API docs (docs.bitfinex.com) and, where noted, against real
> **public, unauthenticated, no-money** payload captures recorded 2026-07-05,
> 2026-09-25 (WS ticker pushes) and 2026-10-28 (liquidations, public trades,
> `status/deriv?keys=ALL`, WS ticker frames; see `test/fixtures/*.json`). Every model file also carries a short
> in-source comment pointing back to the relevant doc page.
>
> Column key: **Model** = the class in `src/`. **Live-verified** = a real
> payload was captured and diffed against this table during authoring (see
> fixture file). Anything not live-verified was cross-checked against
> docs.bitfinex.com only (funding offers/credits/loans/ledger/positions/
> trades/orders require an authenticated account — out of scope to capture
> from a no-money exec session).

## `StatusMessagesDeriv` (`src/status-messages-deriv.ts`)

REST `GET /v2/status/deriv?keys=...` array. **Live-verified**
(`test/fixtures/status-messages-deriv.json`, and every key in
`test/fixtures/status-messages-deriv-all.json`). Completed in PR-1 — see H1:
additive only, no existing index shifted.

Validators (audit 2026-10-28, models-validate-false-reject-06): funding is
signed, so `fundingAccrued` (9) and `currentFunding` (12) validate as any
finite number — 62 of the 92 rows in the `keys=ALL` capture carry a negative
value in one of them, and the old greater-than-zero check rejected every one.
`clampMax` (23) accepts `null`, which the capture shows for
`tSPAIN35IXF0:USTF0`.

| Index | Field | Model field | Status |
|---|---|---|---|
| 0 | KEY | `key` | pre-existing |
| 1 | MTS | `timestamp` | pre-existing (validator fixed: was `stringValidator`, now `dateValidator` — a ms-epoch number always failed the old check) |
| 2 | *reserved* | — | — |
| 3 | DERIV_PRICE | `price` | pre-existing |
| 4 | SPOT_PRICE | `priceSpot` | pre-existing |
| 5 | *reserved* | — | — |
| 6 | INSURANCE_FUND_BALANCE | `fundBal` | pre-existing |
| 7 | *reserved* | — | — |
| 8 | NEXT_FUNDING_EVT_MTS | `nextFundingEvtMts` | **added PR-1** (was the `NEXT_FUNDING_EVT_MTS[8]` raw-index read in `BfxPingPongBot/algos/Arbitrage/modules/FundingCostTracker.ts`) |
| 9 | NEXT_FUNDING_ACCRUED | `fundingAccrued` | pre-existing |
| 10 | NEXT_FUNDING_STEP | `fundingStep` | pre-existing |
| 11 | *reserved* | — | — |
| 12 | CURRENT_FUNDING | `currentFunding` | **added PR-1** (was `CURRENT_FUNDING[12]` raw-index) |
| 13–14 | *reserved* | — | — |
| 15 | MARK_PRICE | `markPrice` | **added PR-1** (was `MARK_PRICE[15]` raw-index) |
| 16–17 | *reserved* | — | — |
| 18 | OPEN_INTEREST | `openInterest` | **added PR-1** (was `OPEN_INTEREST[18]` raw-index) |
| 19–21 | *reserved* | — | — |
| 22 | CLAMP_MIN | `clampMin` | pre-existing |
| 23 | CLAMP_MAX | `clampMax` | pre-existing |

Source: docs.bitfinex.com/reference/rest-public-derivatives-status.

## `FundingTicker` (`src/funding-ticker.ts`) — REST bulk ticker, funding row

REST `GET /v2/tickers?symbols=...` array for an `f`-prefixed symbol.
**Live-verified** (`test/fixtures/funding-ticker.json`, `fUSD`). Fixed in
PR-1: bidPeriod/bidSize and askPeriod/askSize were swapped, `frr` was
validated as a bool, and `frrAmountAvailable`/`firstTrade` were missing. No
consumer imported this model before the fix (grepped clean across
BfxPingPongBot / jc-mcp-finanzas-bitfinex / BotEventAggregator), so this is a
correction, not a breaking change for real traffic.

| Index | Field | Model field | Status |
|---|---|---|---|
| 0 | SYMBOL | `symbol` | pre-existing |
| 1 | FRR | `frr` | pre-existing (validator fixed: was `boolValidator`, now `numberValidator` — frr is a float rate) |
| 2 | BID | `bid` | pre-existing |
| 3 | BID_PERIOD | `bidPeriod` | **fixed PR-1** (was mapped to index 4) |
| 4 | BID_SIZE | `bidSize` | **fixed PR-1** (was mapped to index 3) |
| 5 | ASK | `ask` | pre-existing |
| 6 | ASK_PERIOD | `askPeriod` | **fixed PR-1** (was mapped to index 7) |
| 7 | ASK_SIZE | `askSize` | **fixed PR-1** (was mapped to index 6) |
| 8 | DAILY_CHANGE | `dailyChange` | pre-existing |
| 9 | DAILY_CHANGE_RELATIVE | `dailyChangePerc` | pre-existing |
| 10 | LAST_PRICE | `lastPrice` | pre-existing |
| 11 | VOLUME | `volume` | pre-existing |
| 12 | HIGH | `high` | pre-existing |
| 13 | LOW | `low` | pre-existing |
| 14–15 | *reserved* | — | — |
| 16 | FRR_AMOUNT_AVAILABLE | `frrAmountAvailable` | **added PR-1** |
| 17 | FIRST_TRADE | `firstTrade` | **added PR-1** (also on the WS `fticker` push, at index 16 — see below) |

Source: docs.bitfinex.com/reference/rest-public-tickers.

**Former gap, fixed in audit round 2 (2026-10-28):** `symbolValidator` used
to read from `src/data/symbols.ts`, a static trading-pairs-only snapshot with
zero funding-currency (`f`-prefixed) entries, so `FundingTicker.validate()`
always failed the `symbol` field on real data (e.g. `fUSD`). The symbol and
currency validators now check format, the funding models validate `symbol`
with `fundingSymbolValidator`, and `test/symbol-validators.test.ts` holds
them to the live `conf/pub:list:*` listings
(`test/recordings/conf-symbol-lists.json`).

## `FundingTickerChannel` (`src/funding-ticker-channel.ts`) — WS `fticker` channel — **new in PR-1**

WS public `fticker` channel payload for a funding currency. Channel-scoped
(no `SYMBOL`), so every field is at index-1 relative to `FundingTicker`,
`FIRST_TRADE` included: an earlier revision of this table called it
REST-only, but recorded `fUSD` ticker frames (2026-09-25 and 2026-10-28)
are 17 elements long and end in `1469734163000` at index 16. **Live-verified**
(`test/fixtures/funding-ticker-channel.json`, derived from the same `fUSD`
capture, reshaped per the WS docs). This closes the funding-channel model
gap named in the design doc — `BfxLendingBot/modules/exchange/
WebSocketManager.py:_process_funding_ticker()` hand-decodes this exact
shape today (`data[0..9]`, missing volume/high/low/frrAmountAvailable).

| Index | Field | Model field |
|---|---|---|
| 0 | FRR | `frr` |
| 1 | BID | `bid` |
| 2 | BID_PERIOD | `bidPeriod` |
| 3 | BID_SIZE | `bidSize` |
| 4 | ASK | `ask` |
| 5 | ASK_PERIOD | `askPeriod` |
| 6 | ASK_SIZE | `askSize` |
| 7 | DAILY_CHANGE | `dailyChange` |
| 8 | DAILY_CHANGE_RELATIVE | `dailyChangePerc` |
| 9 | LAST_PRICE | `lastPrice` |
| 10 | VOLUME | `volume` |
| 11 | HIGH | `high` |
| 12 | LOW | `low` |
| 13–14 | *reserved* | — |
| 15 | FRR_AMOUNT_AVAILABLE | `frrAmountAvailable` |
| 16 | FIRST_TRADE | `firstTrade` (nullable) |

Source: docs.bitfinex.com/reference/ws-public-ticker (funding currency row).

## `TradingTickerChannel` (`src/trading-ticker-channel.ts`) — WS `ticker` channel, trading pair

Channel-scoped (no `SYMBOL`), so every field is at index-1 relative to
`TradingTicker`. **Live-verified**: recorded `tBTCUSD` ticker frames
(2026-09-25 and 2026-10-28) are 11 elements long and end in
`1358182043000` at index 10 (`test/fixtures/trading-ticker-channel.json`).

| Index | Field | Model field |
|---|---|---|
| 0 | BID | `bid` |
| 1 | BID_SIZE | `bidSize` |
| 2 | ASK | `ask` |
| 3 | ASK_SIZE | `askSize` |
| 4 | DAILY_CHANGE | `dailyChange` |
| 5 | DAILY_CHANGE_RELATIVE | `dailyChangePerc` |
| 6 | LAST_PRICE | `lastPrice` |
| 7 | VOLUME | `volume` |
| 8 | HIGH | `high` |
| 9 | LOW | `low` |
| 10 | FIRST_TRADE | `firstTrade` (nullable) |

Source: docs.bitfinex.com/reference/ws-public-ticker (trading pair row).

## `Liquidations` (`src/liquidations.ts`) — REST `GET /v2/liquidations/hist`

**Live-verified** (`test/fixtures/liquidations.json`, recorded 2026-10-28).
The response wraps every row one level deeper than other collections —
`[[["pos", ...]], [["pos", ...]], ...]` — and `Liquidations.unserialize()` /
`validate()` peel that level off, so a full response decodes to one object
per row. `isMatch` / `isMarketSold` are the wire 0/1 and stay numbers (no
`boolFields`), so they validate as 0 or 1, not as booleans.

| Index | Field | Model field | Status |
|---|---|---|---|
| 0 | `"pos"` | — | constant tag |
| 1 | POS_ID | `posId` | pre-existing |
| 2 | MTS | `mtsUpdated` | pre-existing |
| 3 | *placeholder* | — | — |
| 4 | SYMBOL | `symbol` | pre-existing |
| 5 | AMOUNT | `amount` | pre-existing |
| 6 | BASE_PRICE | `basePrice` | pre-existing |
| 7 | *placeholder* | — | — |
| 8 | IS_MATCH | `isMatch` | pre-existing (validator fixed: 0/1, was `boolValidator`) |
| 9 | IS_MARKET_SOLD | `isMarketSold` | pre-existing (validator fixed: 0/1, was `boolValidator`) |
| 10 | *placeholder* | — | — |
| 11 | PRICE_ACQUIRED (docs name) | `liquidationPrice` | **added 2026-10-28** (nullable; `null` on live rows; named after upstream bitfinexcom/bfx-api-node-models PR #59; two-way alias `priceAcquired`, the docs name, added for G83) |

Source: docs.bitfinex.com/reference/rest-public-liquidations.

## `PublicTrade` (`src/public-trade.ts`) — REST `trades/{symbol}/hist`, WS `trades`

Two layouts, chosen by the **width of a row** (for a collection, its first
row), never by the collection's length: a 5-row trading snapshot used to
decode with the funding layout until 2026-10-28. **Live-verified**
(`test/fixtures/public-trades-trading.json`,
`test/fixtures/public-trades-funding.json`, both 5-row `limit=5` captures).

| Layout | Width | Index → model field |
|---|---|---|
| Trading pair (`t…`) | 4 | 0 ID `id`, 1 MTS `mts`, 2 AMOUNT `amount`, 3 PRICE `price` |
| Funding currency (`f…`) | 5 | 0 ID `id`, 1 MTS `mts`, 2 AMOUNT `amount`, 3 RATE `rate`, 4 PERIOD `period` |

Source: docs.bitfinex.com/reference/rest-public-trades and ws-public-trades.

## Order book (`src/order-book.ts`) — REST `book/{symbol}/{P0|R0}`, WS `book`

Rows stay positional arrays; the model tells trading from funding by row
width (4 = funding). Checksum semantics are documented with the order-book
fixes, not here.

| Precision | Layout | Width | Index → field |
|---|---|---|---|
| P0 (aggregated) | Trading | 3 | 0 PRICE, 1 COUNT, 2 AMOUNT |
| P0 (aggregated) | Funding | 4 | 0 RATE, 1 PERIOD, 2 COUNT, 3 AMOUNT |
| R0 (raw) | Trading | 3 | 0 ORDER_ID, 1 PRICE, 2 AMOUNT |
| R0 (raw) | Funding | 4 | 0 OFFER_ID, 1 PERIOD, 2 RATE, 3 AMOUNT |

Source: docs.bitfinex.com/reference/rest-public-book, ws-public-books and
ws-public-raw-books.

## Other channels (verified against docs.bitfinex.com, not modified in PR-1)

These pre-existing models were cross-checked against docs.bitfinex.com
during PR-1 authoring (per §2.2's "review artifact" mandate) but are **out
of PR-1 scope** — no source changes. Documented here so the full
per-channel truth table this doc promises exists in one place; PR-2→5 use
this table as their merge prerequisite.

### `Order` (`src/order.ts`)

REST/WS order array. Matches docs.bitfinex.com/reference/rest-auth-retrieve-orders
exactly: `id:0, gid:1, cid:2, symbol:3, mtsCreate:4, mtsUpdate:5, amount:6,
amountOrig:7, type:8, typePrev:9, mtsTIF:10, flags:12, status:13, price:16,
priceAvg:17, priceTrailing:18, priceAuxLimit:19, notify:23, hidden:24,
placedId:25, routing:28, meta:31`. No gap found.

Leverage has no slot of its own: the docs give it only inside META as `$F33`
("$F33 = Leverage (int)"). `Order#lev` is a getter over it (an explicit `lev`
input wins); it is not in `fields`, so `serialize()`/`toJS()` never carry it.

Self-match protection has no slot either: rest-auth-submit-order takes it only
in the request `meta` object (`meta: {protect_selfmatch: 1}`).
`Order#protectSelfMatch` is a getter/setter over META `protect_selfmatch` (the
setter writes `1` into a copy of META or drops the key); it is not in `fields`,
so it travels inside `meta` only.

### `FundingOffer` (`src/funding-offer.ts`)

Matches docs.bitfinex.com/reference/rest-auth-funding-offers: `id:0,
symbol:1, mtsCreate:2, mtsUpdate:3, amount:4, amountOrig:5, type:6,
flags:9, status:10, rate:14, period:15, notify:16, hidden:17, renew:19,
rateReal:20`. No index gap. Validators fixed 2026-10-28
(models-fundingoffer-validate-01): `validate()` carried validators for
`mtsOpening`, `mtsLastPayout` and `noClose` — FundingCredit/FundingLoan
fields with no slot in an offer row — so every array input failed with "no
field index declared". They are gone, and `rateReal` (a documented
placeholder sent as `null`) is nullable.

### `FundingCredit` (`src/funding-credit.ts`) / `FundingLoan` (`src/funding-loan.ts`)

Matches docs.bitfinex.com/reference/rest-auth-funding-credits and
rest-auth-funding-loans: `id:0, symbol:1, side:2, mtsCreate:3, mtsUpdate:4,
amount:5, flags:6, status:7, rate:11, period:12, mtsOpening:13,
mtsLastPayout:14, notify:15, hidden:16, renew:18, rateReal:19, noClose:20`
(+ `positionPair:21` on credits only — loans have no position pair). This
is the shape `BfxLendingBot/modules/exchange/Bitfinex.py` should target for
its `wire_decode.py` named constants (PR-5) instead of the ad-hoc
`loan[14]`/`loan[15]` reads currently in `_parse()`.

G56 (2026-12-04): `validate()` rejected every docs example row of these two
models and of FundingOffer's history. Checked against rest-auth-funding-loans,
rest-auth-funding-loans-hist, rest-auth-funding-credits,
rest-auth-funding-credits-hist, rest-auth-funding-offers and
rest-auth-funding-offers-hist: FLAGS (6) and the placeholder at 19
(`rateReal`) are `null` in all four loan/credit examples, and the offers-hist
example sends `null` at TYPE (6) and FLAGS (9). Those validators are
nullable now. NOTIFY, HIDDEN and RENEW are also `null` in some examples; the
bool decoding reads `null` as `false`, so they already passed. (G61,
2026-12-04: in `validate()` a bool slot accepts only 1, 0, `null` or a real
boolean; any other value, such as `'x'` or 2, is rejected as "must be a
bool" instead of decoding to `false`.) RATE_TYPE (8)
is `null` on loans-hist but has no validator. Every docs example row passes
`validate()` raw, unserialized and as an instance
(test/funding-docs-rows.test.ts).

### `LedgerEntry` (`src/ledger-entry.ts`)

Docs list `wallet` at index 2 (docs.bitfinex.com/reference/rest-auth-ledgers),
but this model maps `wallet: null` (never read positionally) while `mts`
stays at index 3, `amount` at 5, `balance` at 6, `description` at 8 — all of
which match the docs. This is a pre-existing, deliberate choice in this
library (the account-scoped `wallet` field requires an authenticated
capture to confirm one way or the other) — left untouched; flagged for
PR-5's ledger `wire_decode.py` constants to double-check against a real
authenticated ledger response before relying on index 2.

### `Trade` (`src/trade.ts`)

Matches docs.bitfinex.com/reference/rest-auth-trades: `id:0, symbol:1,
mtsCreate:2, orderID:3, execAmount:4, execPrice:5, orderType:6,
orderPrice:7, maker:8, fee:9, feeCurrency:10, cid:11`.

| Index | Field | Model field | Status |
|---|---|---|---|
| 3 | ORDER_ID | `orderID` | pre-existing (validator fixed 2026-10-28: a number, was `stringValidator`) |
| 9, 10 | FEE, FEE_CURRENCY | `fee`, `feeCurrency` | pre-existing (validators nullable 2026-10-28: a `te` row sends both as `null`; the fee arrives on `tu`) |
| 11 | CID | `cid` | **added 2026-10-28** (models-trade-cid-05; nullable — `null` for orders placed without a client id, absent on 11-element rows) |

Trade rows are authenticated, so the tests use rows shaped per the docs page,
not a recording.

### `FundingTrade` (`src/funding-trade.ts`)

docs.bitfinex.com/reference/rest-auth-funding-trades: `id:0, symbol:1,
mtsCreate:2, offerID:3, amount:4, rate:5, period:6, maker:7`. `maker` is
1 or null on the wire (ws-auth-funding-trades: "1 if true, null if false";
the REST hist row sends a null placeholder) and stays a number (no
`boolFields`); it validates as 1, 0 or null since
2026-10-28 (was `boolValidator`, which rejected every real row).

### `Wallet` / `WalletHist` — wallet types

`WALLET_TYPES` (`src/data/wallet-types.ts`) lists `exchange`, `margin` and
`funding` (the names Bitfinex serves today, docs.bitfinex.com/reference/
rest-auth-wallets) plus the legacy `trading` and `deposit`, which
`WalletHist.type` keeps exposing. Before 2026-10-28 `margin` and `funding`
wallets failed `validate()`.

`balanceAvailable:4` is nullable in `validate()` (G49, 2026-12-04):
docs.bitfinex.com/reference/ws-auth-wallets types BALANCE_AVAILABLE as
"Float / Null … null if the value has not yet been calculated". `WalletHist`
applies the same rule by inference: REST wallets-history has no doc page.

### `Position` (`src/position.ts`)

`symbol:0, status:1, amount:2, basePrice:3, marginFunding:4,
marginFundingType:5, pl:6, plPerc:7, liquidationPrice:8, leverage:9, id:11,
mtsCreate:12, mtsUpdate:13, type:15, collateral:17, collateralMin:18,
meta:19` — checked 2026-12-04 against docs.bitfinex.com ws-auth-positions,
rest-auth-positions, rest-auth-positions-snap, rest-auth-positions-audit,
rest-auth-positions-hist and rest-auth-position-claim. The indices match;
the types and nullability gaps found there are G44 and G50 below.

**Nullable calculated fields (G44, 2026-12-04).** `pl:6, plPerc:7,
liquidationPrice:8, leverage:9` are typed `number | null`
(`POSITION_CALC_FIELDS`). docs.bitfinex.com/reference/ws-auth-positions:
"If the value is equal to 'null' this means that the newly calculated value
is not yet available" (its example `pu` frame carries all four as `null`;
the field table marks PRICE_LIQ explicitly). The REST positions snapshot
(rest-auth-positions-snap) and audit (rest-auth-positions-audit) endpoints
send slots 6–10 as placeholders, so those rows always carry `null` there.
`validate()` accepts `null` (or an absent value) in these four slots;
`toString()` renders an unavailable P/L or liquidation price as `n/a`. `null`
means unknown, never zero; `Position#carryForwardCalcFields(previous)` is the
opt-in last-known-value fill (single positions only; it throws on a
collection).

G50: MARGIN_FUNDING_TYPE (5) and TYPE (15) are Int on the wire (0 = daily /
term funding; 0 = margin / 1 = derivatives) and validate as numbers. The
docs' examples carry `null` placeholders: `ps`/`pu` at MTS_CREATE (12),
MTS_UPDATE (13) and COLLATERAL_MIN (18); snap/hist rows at 15/17/18/19;
audit rows at 15/18 (COLLATERAL is 0 there). Slots 12/13/15/17/18 are typed
`number | null`. META (19) is "JSON str" in the REST tables: an object in
most examples, `null` on snap/hist, a JSON string on position-claim, so it
is typed `Record<string, unknown> | string | null`. Every docs example row
(ps, pu, positions, snap, audit, hist) passes `validate()` raw, unserialized
and as an instance (test/position.test.ts).

### `TradingTicker` (`src/trading-ticker.ts`)

REST/WS trading-pair ticker. **Live-verified** against a real `tBTCUSD`
capture: `symbol:0, bid:1, bidSize:2, ask:3, askSize:4, dailyChange:5,
dailyChangePerc:6, lastPrice:7, volume:8, high:9, low:10, firstTrade:11`.
`FIRST_TRADE` (index 11, `1358182043000` in the live capture) was appended
by Bitfinex on 2026-09-23 and is modeled as a nullable `firstTrade`; the WS
`ticker` push carries the same value at index 10 (`TradingTickerChannel`
above).

### `Movement` (`src/movement.ts`)

docs.bitfinex.com/reference/rest-auth-movements: `id:0, currency:1,
currencyName:2, mtsStarted:5, mtsUpdated:6, status:9, amount:12, fees:13,
destinationAddress:16, paymentId:17, transactionId:20, note:21`. Slots 3-4,
7-8, 10-11, 14-15 and 18-19 are the doc's `[ . . . ]` placeholders.
`paymentId` (PAYMENT_ID, "if relevant") was **added 2026-12-03** (G33) and is
nullable; `note` (WITHDRAW_TRANSACTION_NOTE, optional: a string in the doc's
withdrawal example, `null` in its deposit example) validates as nullable since
the same change. `amount` and `fees` are passed through as Bitfinex sends
them, signed: the doc types them String and quotes them in its example, so
`validate()` accepts a number or a decimal string. `destinationAddress` and
`transactionId` validate as nullable, because a wire transfer has neither (from
the movement-info example). `id` validates as a number: the doc's table types
it String, but its examples send it unquoted. Movement rows are authenticated, so the tests use rows shaped per the docs
page, not a recording.

### `MovementInfo` (`src/movement-info.ts`)

docs.bitfinex.com/reference/movement-info (page updated 2026-12-14): slots
0-2, 5-6, 9, 12-13, 16-17 and 20-21 as in `Movement`, plus `remark:4,
bankFees:24, bankRouterId:25, externalBankMovId:28, externalBankMovStatus:29,
externalBankMovDescription:30, externalBankAccInfo:31`. The page's names for
`currencyName`, `memo` and `note` are CURRENCY_METHOD, PAYMENT_ID and
MOVEMENT_NOTE; `externalBankAccInfo` is an object. The address, memo and
transaction id are null in the page's wire example. The bank fields and
`remark` validate as nullable by assumption: the page has no crypto example.

### `UserInfo` (`src/user-info.ts`)

docs.bitfinex.com/reference/rest-auth-info-user (page updated 2026-04-03). All
36 named slots are mapped since 2026-12-03 (G33; only `id`, `email`,
`username`, `timezone`, `isPaperTradeEnabled` and `isUserMerchant` before).
Every "1 if true" int is a bool field, so `null` decodes to `false`.

| Index | Doc field | Model field |
|---|---|---|
| 0, 1, 2 | ID, EMAIL, USERNAME | `id`, `email`, `username` |
| 3 | MTS_ACCOUNT_CREATE | `mtsAccountCreate` |
| 4 | VERIFIED | `isVerified` (bool) |
| 5 | VERIFICATION_LEVEL | `verificationLevel` |
| 7, 8, 9 | TIMEZONE, LOCALE, COMPANY | `timezone`, `locale`, `company` |
| 10 | EMAIL_VERIFIED | `isEmailVerified` (bool) |
| 12 | SUBACCOUNT_TYPE (type "TBD" in the doc) | `subaccountType` (no validator) |
| 14 | MTS_MASTER_ACCOUNT_CREATE | `mtsMasterAccountCreate` |
| 15, 16 | GROUP_ID, MASTER_ACCOUNT_ID | `groupId`, `masterAccountId` |
| 17 | INHERIT_MASTER_ACCOUNT_VERIFICATION | `inheritsMasterAccountVerification` (bool) |
| 18, 19 | IS_GROUP_MASTER, GROUP_WITHDRAW_ENABLED | `isGroupMaster`, `isGroupWithdrawEnabled` (bool) |
| 21, 22, 23 | PPT_ENABLED, MERCHANT_ENABLED, COMPETITION_ENABLED | `isPaperTradeEnabled`, `isUserMerchant`, `isCompetitionEnabled` (bool) |
| 26 | 2FA_MODES | `twoFactorModes` (string array) |
| 28-32 | IS_SECURITIES_MASTER, SECURITIES_ENABLED, IS_SECURITIES_INVESTOR_ACCREDITED, IS_SECURITIES_EL_SALVADOR, IS_SECURITIES_AIFC | `isSecuritiesMaster`, `isSecuritiesEnabled`, `isSecuritiesInvestorAccredited`, `isSecuritiesElSalvador`, `isSecuritiesAifc` (bool) |
| 38, 39 | ALLOW_DISABLE_CTXSWITCH, CTXSWITCH_DISABLED | `allowDisableCtxSwitch`, `isCtxSwitchDisabled` (bool) |
| 42 | HIGH_NET_WORTH | `isHighNetWorth` (bool) |
| 44 | TIME_LAST_LOGIN (string, ISO 8601 in the example) | `timeLastLogin` |
| 47 | VERIFICATION_LEVEL_SUBMITTED | `verificationLevelSubmitted` |
| 49, 50 | COMP_COUNTRIES, COMP_COUNTRIES_RESID | `compCountries`, `compCountriesResid` (string arrays) |
| 51 | COMPL_ACCOUNT_TYPE | `complAccountType` |
| 53 | PERMITTED_BENEFICIARY | `isPermittedBeneficiary` (bool) |
| 54 | IS_MERCHANT_ENTERPRISE | `isMerchantEnterprise` (bool) |

Placeholders: 6, 11, 13, 20, 24-25, 27, 33-37, 40-41, 43, 45-46, 48, 52. The
doc's field table and its 55-element example response agree on every slot
except IS_SECURITIES_AIFC (32), HIGH_NET_WORTH (42) and PERMITTED_BENEFICIARY
(53): the table names them, the example labels them PLACEHOLDER (value
`null`). Those three rest on the table alone. BfxPingPongBot's paper-account
guard (`lib/security/testAccountGuard.ts`) reads PPT_ENABLED at 21, but it took
that index from the same doc page: it is not a wire recording. No slot here
has been checked against a live response.
