import { ok } from '../api.mjs'

export function registerPushRoutes(app, { accounts, push }) {
  app.get('/api/push/key', (request, reply) => {
    accounts.requireUser(request)
    return ok(reply, { available: push.available, publicKey: push.publicKey })
  })
  app.post('/api/push/subscription', (request, reply) =>
    ok(reply, push.add(accounts.requireUser(request).id, request.body)),
  )
  app.delete('/api/push/subscription', (request, reply) =>
    ok(
      reply,
      push.remove(accounts.requireUser(request).id, request.body?.endpoint),
    ),
  )
  app.post('/api/push/status', (request, reply) =>
    ok(
      reply,
      push.status(accounts.requireUser(request).id, request.body?.endpoint),
    ),
  )
}
