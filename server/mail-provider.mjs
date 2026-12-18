export class MailSendError extends Error {
  constructor(category, unknown = false, providerCode = 'UNCLASSIFIED_ERROR') {
    super(category)
    this.category = category
    this.unknown = unknown
    this.providerCode = providerCode
  }
}

export function mapSesError(error) {
  const code = String(error?.code ?? error?.cause?.code ?? '')
  const providerCode = /^(?:(?:FailedOperation|InvalidParameterValue|AuthFailure|OperationDenied|LimitExceeded|RequestLimitExceeded|InternalError|ResourceInsufficient|ResourceUnavailable|MissingParameter|InvalidParameter|UnsupportedOperation|UnknownParameter)(?:\.[A-Za-z0-9]+)?|E(?:TIMEDOUT|CONNRESET|NOTFOUND)|ERR_MODULE_NOT_FOUND|RequestTimeout)$/.test(code)
    ? code
    : 'UNCLASSIFIED_ERROR'
  const mapped = (category, unknown = false) =>
    new MailSendError(category, unknown, providerCode)
  if (/Template|WrongContentJson|MissingEmailContent|WithOutPermission/i.test(code)) return mapped('template')
  if (/Sender|SendAddress|FromEmail/i.test(code)) return mapped('sender')
  if (/AuthFailure|Credential|Secret/i.test(code))
    return mapped('credentials')
  if (/Quota|Balance|Limit|Frequency/i.test(code))
    return mapped('quota')
  if (/EmailAddress|IncorrectEmail|Receiver|Recipients|Destination/i.test(code))
    return mapped('recipient')
  if (/^MissingParameter(?:\.|$)/.test(code)) return mapped('request')
  if (code === 'FailedOperation.SendEmailErr') return mapped('provider')
  if (
    /Timeout|ETIMEDOUT|ECONNRESET|ENOTFOUND/i.test(code) ||
    /timeout/i.test(String(error?.message ?? ''))
  )
    return mapped('timeout', true)
  return mapped('unknown', true)
}

export class TencentSesMailProvider {
  constructor({
    secretId,
    secretKey,
    region,
    fromEmail,
    templateId,
    client,
  } = {}) {
    if (
      !secretId ||
      !secretKey ||
      !region ||
      !fromEmail ||
      !Number.isInteger(Number(templateId)) ||
      Number(templateId) <= 0
    )
      throw new Error('腾讯云 SES 配置缺失或无效')
    this.config = {
      secretId,
      secretKey,
      region,
      fromEmail,
      templateId: Number(templateId),
    }
    this.client = client
  }

  async sendVerificationCode(email, code) {
    try {
      if (!this.client) {
        const { default: tencentcloud } =
          await import('tencentcloud-sdk-nodejs-ses')
        const Client = tencentcloud.ses.v20201002.Client
        this.client = new Client({
          credential: {
            secretId: this.config.secretId,
            secretKey: this.config.secretKey,
          },
          region: this.config.region,
          profile: {
            httpProfile: {
              endpoint: 'ses.tencentcloudapi.com',
              reqTimeout: 10,
            },
          },
        })
      }
      const response = await this.client.SendEmail({
        FromEmailAddress: `Karma Loop <${this.config.fromEmail}>`,
        Destination: [email],
        Template: {
          TemplateID: this.config.templateId,
          TemplateData: JSON.stringify({ code }),
        },
        Subject: 'Karma Loop 验证码',
        TriggerType: 1,
      })
      return {
        messageId: response?.MessageId ?? response?.Response?.MessageId ?? null,
      }
    } catch (error) {
      throw mapSesError(error)
    }
  }
}

export class MockMailProvider {
  constructor(send = async () => ({ messageId: 'mock-message' })) {
    this.send = send
  }
  sendVerificationCode(email, code, purpose) {
    return this.send(email, code, purpose)
  }
}
