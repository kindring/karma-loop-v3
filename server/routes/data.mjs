import { ok } from '../api.mjs'
import { matchesIfNoneMatch } from '../http-cache.mjs'

export function registerDataRoutes(app, { accounts, data }) {
  app.get('/api/data', (request, reply) => {
    const user = accounts.requireUser(request)
    const result = data.read(user.id)
    const etag = `W/"u${user.id}-r${result.revision}-${result.digests.overall.slice(0, 12)}"`
    reply.header('Cache-Control', 'private, no-cache')
    reply.header('ETag', etag)
    if (matchesIfNoneMatch(request.headers['if-none-match'], etag)) {
      return reply.code(304).send()
    }
    return ok(reply, result)
  })
  app.get('/api/data/bootstrap', (request, reply) => {
    const user = accounts.requireUser(request)
    const limit = request.query?.limit
    const result = data.readBootstrap(user.id, { limit })
    const etag = `W/"u${user.id}-b${result.revision}-${result.digests.overall.slice(0, 12)}-l${result.paging.limit}"`
    reply.header('Cache-Control', 'private, no-cache')
    reply.header('ETag', etag)
    if (matchesIfNoneMatch(request.headers['if-none-match'], etag)) {
      return reply.code(304).send()
    }
    return ok(reply, result)
  })
  app.get('/api/data/page', (request, reply) => {
    const user = accounts.requireUser(request)
    return ok(
      reply,
      data.readPage(user.id, {
        collection: request.query?.collection ?? 'all',
        offset: request.query?.offset ?? 0,
        limit: request.query?.limit ?? 100,
        from: request.query?.from ?? '',
        to: request.query?.to ?? '',
      }),
    )
  })
  app.get('/api/data/diff', (request, reply) => {
    const user = accounts.requireUser(request)
    reply.header('Cache-Control', 'private, no-store')
    return ok(
      reply,
      data.readDiff(user.id, {
        sinceRevision: request.query?.sinceRevision,
        sinceEpoch: request.query?.sinceEpoch,
        digest: request.query?.digest,
      }),
    )
  })
  app.patch('/api/data/diff', (request, reply) =>
    ok(reply, data.applyDiff(accounts.requireUser(request).id, request.body)),
  )
  app.put('/api/data', (request, reply) =>
    ok(reply, data.write(accounts.requireUser(request).id, request.body)),
  )
  app.post('/api/data/import', (request, reply) =>
    ok(reply, data.write(accounts.requireUser(request).id, request.body, true)),
  )
  app.post('/api/shop/actions', (request, reply) =>
    ok(reply, data.shopAction(accounts.requireUser(request).id, request.body)),
  )
  app.post('/api/shop/redeem', (request, reply) =>
    ok(reply, data.shopAction(accounts.requireUser(request).id, {
      revision: request.body?.revision,
      type: 'wish',
      id: request.body?.id,
    })),
  )
  app.post('/api/shop/fulfill', (request, reply) =>
    ok(reply, data.fulfillWish(accounts.requireUser(request).id, request.body)),
  )
}
