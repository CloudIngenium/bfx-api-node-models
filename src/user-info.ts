import { numberValidator } from './validators/number.js'
import { stringValidator } from './validators/string.js'
import { boolValidator } from './validators/bool.js'
import { dateValidator } from './validators/date.js'
import { nullable } from './validators/nullable.js'
import { Model } from './model.js'

/**
 * Every named slot of `POST /v2/auth/r/info/user`
 * (docs.bitfinex.com/reference/rest-auth-info-user). The doc's `[ . . . ]`
 * placeholder slots (6, 11, 13, 20, 24-25, 27, 33-37, 40-41, 43, 45-46, 48,
 * 52) stay unmapped. Every "1 if true" int is a bool field: Bitfinex sends
 * `null` for several of them (the doc's own example has PPT_ENABLED and
 * COMPETITION_ENABLED null), and a bool field decodes anything but 1 as false.
 */
const boolFields = [
  'isVerified',
  'isEmailVerified',
  'inheritsMasterAccountVerification',
  'isGroupMaster',
  'isGroupWithdrawEnabled',
  'isPaperTradeEnabled',
  'isUserMerchant',
  'isCompetitionEnabled',
  'isSecuritiesMaster',
  'isSecuritiesEnabled',
  'isSecuritiesInvestorAccredited',
  'isSecuritiesElSalvador',
  'isSecuritiesAifc',
  'allowDisableCtxSwitch',
  'isCtxSwitchDisabled',
  'isHighNetWorth',
  'isPermittedBeneficiary',
  'isMerchantEnterprise'
]
const fields = {
id: 0,
  email: 1,
  username: 2,
  mtsAccountCreate: 3,
  isVerified: 4,
  verificationLevel: 5,
  timezone: 7,
  locale: 8,
  company: 9,
  isEmailVerified: 10,
  subaccountType: 12,
  mtsMasterAccountCreate: 14,
  groupId: 15,
  masterAccountId: 16,
  inheritsMasterAccountVerification: 17,
  isGroupMaster: 18,
  isGroupWithdrawEnabled: 19,
  isPaperTradeEnabled: 21,
  isUserMerchant: 22,
  isCompetitionEnabled: 23,
  twoFactorModes: 26,
  isSecuritiesMaster: 28,
  isSecuritiesEnabled: 29,
  isSecuritiesInvestorAccredited: 30,
  isSecuritiesElSalvador: 31,
  isSecuritiesAifc: 32,
  allowDisableCtxSwitch: 38,
  isCtxSwitchDisabled: 39,
  isHighNetWorth: 42,
  timeLastLogin: 44,
  verificationLevelSubmitted: 47,
  compCountries: 49,
  compCountriesResid: 50,
  complAccountType: 51,
  isPermittedBeneficiary: 53,
  isMerchantEnterprise: 54
}

function stringArrayValidator (v: unknown): string | null {
  return Array.isArray(v) && v.every(s => typeof s === 'string')
    ? null
    : 'must be an array of strings'
}

export class UserInfo extends Model {
  constructor (data: unknown = {}) {
    super({ data, fields, boolFields })
  }

  static unserialize (data: unknown): Record<string, unknown> | Record<string, unknown>[] {
    return super.unserialize({ data, fields, boolFields })
  }

  static validate (data: unknown): Error | null {
    const boolValidators = Object.fromEntries(boolFields.map(f => [f, boolValidator]))

    return super.validate({
      data, fields, boolFields,
      validators: {
        ...boolValidators,
        id: numberValidator,
        email: stringValidator,
        username: stringValidator,
        mtsAccountCreate: nullable(dateValidator),
        verificationLevel: nullable(numberValidator),
        timezone: stringValidator,
        locale: nullable(stringValidator),
        company: nullable(stringValidator),
        // SUBACCOUNT_TYPE is typed "TBD" in the doc: no shape to check yet.
        mtsMasterAccountCreate: nullable(dateValidator),
        groupId: nullable(numberValidator),
        masterAccountId: nullable(numberValidator),
        twoFactorModes: nullable(stringArrayValidator),
        // The doc types TIME_LAST_LOGIN as a string ("2022-09-06T12:14:14.600Z").
        timeLastLogin: nullable(stringValidator),
        verificationLevelSubmitted: nullable(numberValidator),
        compCountries: nullable(stringArrayValidator),
        compCountriesResid: nullable(stringArrayValidator),
        complAccountType: nullable(stringValidator)
      }
    })
  }
}
