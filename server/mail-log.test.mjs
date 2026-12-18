import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createAppServer } from './index.mjs'
import { MailSendError, MockMailProvider } from './mail-provider.mjs'

test('mail diagnostics show safe status without code or full email', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'karma-mail-log-'))
  const logFile = join(directory, 'logs', 'server.log')
  let code = ''
  let fail = true
  const app = await createAppServer({
    dbPath: join(directory, 'app.sqlite'),
    logFile,
    startupDiagnostics: { event: 'server_startup', imageVersion: 'test-image', codeVersion: 'test-code', sesSdkStatus: 'available' },
    mailProvider: new MockMailProvider(async (_, value) => {
      code = value
      if (fail) throw new MailSendError('template', false, 'FailedOperation.InvalidTemplateID')
      return { messageId: 'message-1' }
    }),
  })
  try {
    await app.listen({ port: 0, host: '127.0.0.1' })
    const base = `http://127.0.0.1:${app.server.address().port}`
    const request = () => fetch(`${base}/api/register/code`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'private@example.com' }),
    })
    assert.equal((await request()).status, 503)
    fail = false
    assert.equal((await request()).status, 200)
  } finally {
    await app.close()
  }
  try {
    const log = await readFile(logFile, 'utf8')
    const entries = log.trim().split('\n').map(JSON.parse)
    assert.ok(entries.some((entry) => entry.event === 'server_startup' && entry.imageVersion === 'test-image' && entry.sesSdkStatus === 'available'))
    const sends = entries.filter((entry) => entry.event === 'mail_send')
    assert.deepEqual(sends.map((entry) => entry.status), ['failed', 'accepted'])
    assert.equal(sends[0].errorCategory, 'template')
    assert.equal(sends[0].providerCode, 'FailedOperation.InvalidTemplateID')
    assert.equal(sends[1].messageId, 'message-1')
    assert.ok(sends.every((entry) => entry.email === 'p***@example.com' && entry.requestId))
    assert.ok(!log.includes('private@example.com'))
    assert.ok(!log.includes(code))
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
