import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import type { AtomicFileDriver } from './accountRepository'

function isMissingFileError(error: unknown): boolean {
  const message =
    error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase()
  return (
    message.includes('does not exist') ||
    message.includes('not found') ||
    message.includes('no such file') ||
    message.includes('enoent')
  )
}

/**
 * Android / iOS private-storage file driver backed by Capacitor Filesystem Directory.Data.
 * Files in Directory.Data live inside the app's private data directory and persist across
 * app restarts and APK upgrades without depending on WebView localStorage.
 */
export function createNativeFileDriver(): AtomicFileDriver {
  return {
    async readText(path: string): Promise<string | null> {
      try {
        const result = await Filesystem.readFile({
          path,
          directory: Directory.Data,
          encoding: Encoding.UTF8,
        })
        if (typeof result.data === 'string') return result.data
        return await result.data.text()
      } catch (error) {
        if (isMissingFileError(error)) return null
        throw error
      }
    },

    async writeText(path: string, content: string): Promise<void> {
      await Filesystem.writeFile({
        path,
        data: content,
        directory: Directory.Data,
        encoding: Encoding.UTF8,
        recursive: true,
      })
    },

    async rename(fromPath: string, toPath: string): Promise<void> {
      await Filesystem.rename({
        from: fromPath,
        to: toPath,
        directory: Directory.Data,
        toDirectory: Directory.Data,
      })
    },

    async deleteFile(path: string): Promise<void> {
      try {
        await Filesystem.deleteFile({
          path,
          directory: Directory.Data,
        })
      } catch (error) {
        if (isMissingFileError(error)) return
        throw error
      }
    },
  }
}
