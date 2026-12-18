import { ok } from '../api.mjs'

const emailCodeBody = {
  type: 'object',
  required: ['email'],
  properties: { email: { type: 'string' } },
}
const registrationBody = {
  type: 'object',
  required: ['email', 'password', 'code'],
  properties: {
    email: { type: 'string' },
    password: { type: 'string' },
    code: { type: 'string' },
  },
}

export function registerAccountRoutes(app, { auth, accounts }) {
  app.get('/api/setup', (_, reply) =>
    ok(reply, { needsSetup: accounts.needsSetup() }),
  )
  app.post(
    '/api/setup/code',
    { schema: { body: emailCodeBody } },
    async (request, reply) => {
      return ok(reply, await accounts.requestSetupCode(request))
    },
  )
  app.post(
    '/api/setup',
    { schema: { body: registrationBody } },
    async (request, reply) =>
      ok(reply, await accounts.createOwner(request, reply), 201),
  )
  app.post(
    '/api/register/code',
    { schema: { body: emailCodeBody } },
    async (request, reply) => {
      return ok(reply, await accounts.requestRegistrationCode(request))
    },
  )
  app.post(
    '/api/register',
    { schema: { body: registrationBody } },
    async (request, reply) =>
      ok(reply, await accounts.registerUser(request, reply), 201),
  )
  app.post(
    '/api/password-reset/code',
    { schema: { body: emailCodeBody } },
    async (request, reply) => {
      return ok(reply, await accounts.requestPasswordResetCode(request))
    },
  )
  app.post(
    '/api/password-reset',
    { schema: { body: registrationBody } },
    async (request, reply) =>
      ok(reply, await accounts.resetPassword(request)),
  )
  app.post('/api/login', async (request, reply) =>
    ok(reply, await accounts.login(request, reply)),
  )

  app.get('/api/session', (request, reply) =>
    ok(reply, accounts.session(request)),
  )
  app.post('/api/logout', (request, reply) => {
    accounts.requireUser(request)
    auth.logout(request, reply)
    return ok(reply)
  })

  app.get('/api/subaccounts', (request, reply) =>
    ok(reply, accounts.listChildren(request)),
  )
  app.post(
    '/api/subaccounts/code',
    { schema: { body: emailCodeBody } },
    async (request, reply) => {
      return ok(reply, await accounts.requestChildCode(request))
    },
  )
  app.post(
    '/api/subaccounts',
    { schema: { body: registrationBody } },
    async (request, reply) =>
      ok(reply, await accounts.createChild(request), 201),
  )
  app.patch('/api/subaccounts/:id', async (request, reply) => {
    await accounts.updateChild(request)
    return ok(reply)
  })
}
