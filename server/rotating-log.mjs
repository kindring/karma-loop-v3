import {
  appendFileSync,
  existsSync,
  mkdirSync,
  renameSync,
  statSync,
  unlinkSync,
} from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import { Writable } from 'node:stream'

const DAY_MS = 24 * 60 * 60 * 1000

export function createRotatingLog(
  filePath,
  {
    maxBytes = 10 * 1024 * 1024,
    maxFiles = 7,
    maxAgeMs = 7 * DAY_MS,
    now = Date.now,
  } = {},
) {
  const directory = dirname(filePath)
  const extension = extname(filePath)
  const name = basename(filePath, extension)
  const rotated = (index) => join(directory, `${name}.${index}${extension}`)
  mkdirSync(directory, { recursive: true })

  const prune = () => {
    const cutoff = now() - maxAgeMs
    for (const file of [
      filePath,
      ...Array.from({ length: maxFiles - 1 }, (_, i) => rotated(i + 1)),
    ]) {
      if (existsSync(file) && statSync(file).mtimeMs < cutoff) unlinkSync(file)
    }
  }
  prune()
  let lastPrune = now()

  const rotate = () => {
    const oldest = rotated(maxFiles - 1)
    if (existsSync(oldest)) unlinkSync(oldest)
    for (let index = maxFiles - 2; index >= 1; index--) {
      const source = rotated(index)
      if (existsSync(source)) renameSync(source, rotated(index + 1))
    }
    if (existsSync(filePath)) {
      if (statSync(filePath).size > maxBytes) unlinkSync(filePath)
      else renameSync(filePath, rotated(1))
    }
  }

  return new Writable({
    write(chunk, _encoding, done) {
      try {
        if (now() - lastPrune >= DAY_MS) {
          prune()
          lastPrune = now()
        }
        const bytes = Buffer.byteLength(chunk)
        if (bytes > maxBytes) {
          console.error('服务端日志条目超过单文件上限，已跳过')
          done()
          return
        }
        if (existsSync(filePath) && statSync(filePath).size + bytes > maxBytes)
          rotate()
        appendFileSync(filePath, chunk)
      } catch (error) {
        console.error('写入服务端日志失败:', error)
      }
      done()
    },
  })
}
