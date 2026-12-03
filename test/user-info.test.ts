import assert from 'node:assert'
import { describe, test } from 'node:test'

import { UserInfo } from '../dist/index.js'

/**
 * `auth/r/info/user` is authenticated, so these rows are not a recording: ROW
 * is the example response from docs.bitfinex.com/reference/rest-auth-info-user,
 * with the three slots the example leaves null but the field table names
 * (IS_SECURITIES_AIFC 32, HIGH_NET_WORTH 42, PERMITTED_BENEFICIARY 53) and the
 * other nulls filled with distinct values, so a misread index lands on a
 * value this test can see.
 */
const ROW = (): unknown[] => {
  const r: unknown[] = Array.from({ length: 55 }, () => null)
  r[0] = 123456; r[1] = 'email@email.com'; r[2] = 'AccountName'
  r[3] = 1613492801000; r[4] = 1; r[5] = 3
  r[7] = 'Lisbon'; r[8] = 'en'; r[9] = 'bitfinex'; r[10] = 1
  r[12] = 'sub'
  r[14] = 1613492802000; r[15] = 79; r[16] = 654321; r[17] = 1; r[18] = 0; r[19] = 1
  r[21] = 1; r[22] = 0; r[23] = 1
  r[26] = ['u2f', 'otp']
  r[28] = 0; r[29] = 1; r[30] = 0; r[31] = 1; r[32] = 1
  r[38] = 1; r[39] = 0
  r[42] = 1
  r[44] = '2022-09-06T12:14:14.600Z'
  r[47] = 2
  r[49] = ['FR', 'FR_Paris']; r[50] = ['FR']; r[51] = 'individual'
  r[53] = 1; r[54] = 1
  return r
}

const EXPECTED = {
  id: 123456,
  email: 'email@email.com',
  username: 'AccountName',
  mtsAccountCreate: 1613492801000,
  isVerified: true,
  verificationLevel: 3,
  timezone: 'Lisbon',
  locale: 'en',
  company: 'bitfinex',
  isEmailVerified: true,
  subaccountType: 'sub',
  mtsMasterAccountCreate: 1613492802000,
  groupId: 79,
  masterAccountId: 654321,
  inheritsMasterAccountVerification: true,
  isGroupMaster: false,
  isGroupWithdrawEnabled: true,
  isPaperTradeEnabled: true,
  isUserMerchant: false,
  isCompetitionEnabled: true,
  twoFactorModes: ['u2f', 'otp'],
  isSecuritiesMaster: false,
  isSecuritiesEnabled: true,
  isSecuritiesInvestorAccredited: false,
  isSecuritiesElSalvador: true,
  isSecuritiesAifc: true,
  allowDisableCtxSwitch: true,
  isCtxSwitchDisabled: false,
  isHighNetWorth: true,
  timeLastLogin: '2022-09-06T12:14:14.600Z',
  verificationLevelSubmitted: 2,
  compCountries: ['FR', 'FR_Paris'],
  compCountriesResid: ['FR'],
  complAccountType: 'individual',
  isPermittedBeneficiary: true,
  isMerchantEnterprise: true
}

/** The doc's [ . . . ] slots: nothing may be mapped onto them. */
const PLACEHOLDERS = [6, 11, 13, 20, 24, 25, 27, 33, 34, 35, 36, 37, 40, 41, 43, 45, 46, 48, 52]

describe('UserInfo: decoding', () => {
  test('every documented index decodes to its field', () => {
    assert.deepStrictEqual(UserInfo.unserialize(ROW()), EXPECTED)
  })

  test('maps all 36 named slots and no placeholder', () => {
    const fields = new UserInfo([])._fields as Record<string, number>
    const indexes = Object.values(fields).sort((a, b) => a - b)
    assert.strictEqual(indexes.length, 36)
    assert.strictEqual(new Set(indexes).size, 36, 'two fields share one slot')
    for (const p of PLACEHOLDERS) assert.ok(!indexes.includes(p), `slot ${p} is a placeholder`)
    for (let i = 0; i <= 54; i++) {
      assert.ok(indexes.includes(i) || PLACEHOLDERS.includes(i), `slot ${i} is neither mapped nor a placeholder`)
    }
  })

  test('the two fields mapped before this change keep their slots', () => {
    const fields = new UserInfo([])._fields as Record<string, number>
    assert.strictEqual(fields.isPaperTradeEnabled, 21)
    assert.strictEqual(fields.isUserMerchant, 22)
  })

  test('a null flag decodes to false, like every bool field in this library', () => {
    const row = ROW(); row[21] = null; row[23] = null
    const u = UserInfo.unserialize(row) as Record<string, unknown>
    assert.strictEqual(u.isPaperTradeEnabled, false)
    assert.strictEqual(u.isCompetitionEnabled, false)
  })
})

describe('UserInfo: round trips', () => {
  test('serialize() writes every mapped slot back where it was read', () => {
    assert.deepStrictEqual(new UserInfo(ROW()).serialize(), ROW())
  })

  test('toJS() of a row equals unserialize() of it', () => {
    assert.deepStrictEqual(new UserInfo(ROW()).toJS(), EXPECTED)
  })

  test('an object input serializes to the same row', () => {
    assert.deepStrictEqual(new UserInfo(EXPECTED).serialize(), ROW())
  })
})

describe('UserInfo: validate()', () => {
  test('accepts the documented row', () => {
    assert.strictEqual(UserInfo.validate(ROW()), null)
  })

  test('accepts the nulls the doc example sends', () => {
    const row = ROW()
    for (const i of [3, 5, 8, 9, 12, 14, 15, 16, 26, 44, 47, 49, 50, 51]) row[i] = null
    assert.strictEqual(UserInfo.validate(row), null)
  })

  test('accepts the decoded object', () => {
    assert.strictEqual(UserInfo.validate(EXPECTED), null)
  })

  test('rejects a 2FA list that is not strings', () => {
    const row = ROW(); row[26] = [1]
    assert.match(String(UserInfo.validate(row)), /twoFactorModes: must be an array of strings/)
  })

  test('rejects a country list that is not an array', () => {
    const row = ROW(); row[49] = 'FR'
    assert.match(String(UserInfo.validate(row)), /compCountries: must be an array of strings/)
  })

  test('rejects a numeric last-login time (the doc types it as a string)', () => {
    const row = ROW(); row[44] = 1662466454600
    assert.match(String(UserInfo.validate(row)), /timeLastLogin: must be a string/)
  })
})
