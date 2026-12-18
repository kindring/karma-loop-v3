import { ok } from '../api.mjs'

export function registerActionRoutes(app, { actions }) {
  app.get('/api/actions', (request, reply) => {
    reply.header('Cache-Control', 'private, no-cache')
    return ok(reply, actions.listActions(request))
  })

  app.get('/api/actions/:id', (request, reply) => {
    reply.header('Cache-Control', 'private, no-cache')
    return ok(reply, actions.getAction(request, request.params.id))
  })

  app.post('/api/actions/execute', (request, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const { statusCode, payload } = actions.execute(request, request.body ?? {})
    return ok(reply, payload, statusCode)
  })

  app.get('/api/actions/executions/:id', (request, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    return ok(reply, actions.getExecution(request, request.params.id))
  })

  app.post('/api/actions/executions/:id/undo', (request, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const { statusCode, payload } = actions.undoExecution(
      request,
      request.params.id,
      request.body ?? {},
    )
    return ok(reply, payload, statusCode)
  })
}
