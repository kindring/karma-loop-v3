import assert from 'node:assert/strict'
import test from 'node:test'
import {
  TencentSesMailProvider,
  MockMailProvider,
  mapSesError,
} from './mail-provider.mjs'

test('SES provider uses approved template configuration and only accepts a MessageId', async () => {
  let sent
  const provider = new TencentSesMailProvider({
    secretId: 'test-id',
    secretKey: 'test-key',
    region: 'ap-guangzhou',
    fromEmail: 'test@example.com',
    templateId: '123',
    client: {
      SendEmail: async (request) => {
        sent = request
        return { MessageId: 'message-1' }
      },
    },
  })
  assert.deepEqual(
    await provider.sendVerificationCode(
      'user@example.com',
      '001234',
      'register',
    ),
    { messageId: 'message-1' },
  )
  assert.equal(sent.FromEmailAddress, 'Karma Loop <test@example.com>')
  assert.deepEqual(sent.Destination, ['user@example.com'])
  assert.deepEqual(sent.Template, {
    TemplateID: 123,
    TemplateData: '{"code":"001234"}',
  })
  assert.equal(sent.Subject, 'Karma Loop 验证码')
  assert.equal(sent.TriggerType, 1)
})

test('SES errors are mapped without returning provider messages or credentials', () => {
  assert.equal(
    mapSesError({ code: 'OperationDenied.TemplateStatusError' }).category,
    'template',
  )
  assert.equal(
    mapSesError({ code: 'AuthFailure.SecretIdNotFound' }).category,
    'credentials',
  )
  assert.equal(mapSesError({ code: 'RequestTimeout' }).unknown, true)
  assert.equal(mapSesError({ code: 'FailedOperation.InvalidTemplateID' }).providerCode, 'FailedOperation.InvalidTemplateID')
  assert.equal(mapSesError({ code: 'FailedOperation.NotAuthenticatedSender' }).category, 'sender')
  assert.equal(mapSesError({ code: 'FailedOperation.InsufficientBalance' }).category, 'quota')
  assert.equal(mapSesError({ code: 'MissingParameter' }).category, 'request')
  assert.equal(mapSesError({ code: 'MissingParameter' }).unknown, false)
  assert.equal(mapSesError({ code: 'FailedOperation.SendEmailErr' }).category, 'provider')
  assert.equal(mapSesError({ code: 'FailedOperation.SendEmailErr' }).unknown, false)
  assert.equal(mapSesError({ code: 'private-secret-value' }).providerCode, 'UNCLASSIFIED_ERROR')
})

test('mock provider keeps code as a six-character string', async () => {
  const provider = new MockMailProvider(async (email, code, purpose) => {
    assert.deepEqual(
      [email, code, purpose],
      ['a@example.com', '000001', 'setup'],
    )
    return { messageId: 'mock-1' }
  })
  assert.deepEqual(
    await provider.sendVerificationCode('a@example.com', '000001', 'setup'),
    { messageId: 'mock-1' },
  )
})
