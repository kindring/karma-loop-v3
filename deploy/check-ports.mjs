import { createServer } from 'node:net'

function parsePorts(argv) {
  const custom = argv
    .map((item) => Number(item))
    .filter((port) => Number.isInteger(port) && port >= 1 && port <= 65535)
  return custom.length ? custom : [4273, 4280, 4373]
}

function checkPort(port, host = '0.0.0.0') {
  return new Promise((resolve) => {
    const server = createServer()
    server.unref()
    server.once('error', (error) => {
      resolve({
        port,
        available: false,
        reason: error?.code ?? String(error),
      })
    })
    server.once('listening', () => {
      server.close(() => {
        resolve({ port, available: true, reason: null })
      })
    })
    server.listen(port, host)
  })
}

const ports = parsePorts(process.argv.slice(2))
const results = await Promise.all(ports.map((port) => checkPort(port)))
let hasConflict = false
for (const item of results) {
  if (item.available) {
    console.log(`[OK] 端口 ${item.port} 空闲可用`)
  } else {
    hasConflict = true
    console.error(`[CONFLICT] 端口 ${item.port} 已被占用或不可绑定 (${item.reason})`)
  }
}
if (hasConflict) {
  process.exit(1)
}
