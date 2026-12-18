import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRotatingLog } from './rotating-log.mjs'

test('log files rotate by size and remove files older than seven days', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'karma-rotation-'))
  const file = join(directory, 'server.log')
  const day = 24 * 60 * 60 * 1000
  let time = Date.now()
  try {
    writeFileSync(join(directory, 'server.1.log'), 'expired\n')
    const old = new Date(time - 8 * day)
    utimesSync(join(directory, 'server.1.log'), old, old)
    const stream = createRotatingLog(file, {
      maxBytes: 30,
      maxFiles: 3,
      maxAgeMs: 7 * day,
      now: () => time,
    })
    assert.equal(existsSync(join(directory, 'server.1.log')), false)

    for (let index = 0; index < 10; index++) stream.write(`entry-${index}\n`)
    let files = readdirSync(directory)
    assert.deepEqual(files.sort(), [
      'server.1.log',
      'server.2.log',
      'server.log',
    ])
    assert.ok(files.every((name) => statSync(join(directory, name)).size <= 30))
    assert.ok(
      files.reduce(
        (sum, name) => sum + statSync(join(directory, name)).size,
        0,
      ) <= 90,
    )
    assert.match(readFileSync(file, 'utf8'), /entry-9/)

    const oldAgain = new Date(time - 8 * day)
    utimesSync(join(directory, 'server.2.log'), oldAgain, oldAgain)
    time += day
    stream.write('latest\n')
    assert.equal(existsSync(join(directory, 'server.2.log')), false)
    assert.match(readFileSync(file, 'utf8'), /latest/)
    stream.end()
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
