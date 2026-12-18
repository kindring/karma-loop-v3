import { registerPlugin } from '@capacitor/core'
import { isNativeApp } from './platform'

interface SecureTokenPluginContract {
  setToken(options: { key: string; value: string }): Promise<void>
  getToken(options: { key: string }): Promise<{ value: string | null }>
  removeToken(options: { key: string }): Promise<void>
}

const SecureToken = registerPlugin<SecureTokenPluginContract>('SecureToken')

function tokenKeyForOrigin(serverOrigin: string): string {
  return `bearer:${serverOrigin.trim().toLowerCase()}`
}

export async function saveSecureToken(
  serverOrigin: string,
  token: string,
): Promise<void> {
  if (!isNativeApp()) return
  await SecureToken.setToken({
    key: tokenKeyForOrigin(serverOrigin),
    value: token,
  })
}

export async function readSecureToken(
  serverOrigin: string,
): Promise<string | null> {
  if (!isNativeApp()) return null
  const result = await SecureToken.getToken({
    key: tokenKeyForOrigin(serverOrigin),
  })
  return typeof result?.value === 'string' && result.value.length > 0
    ? result.value
    : null
}

export async function removeSecureToken(serverOrigin: string): Promise<void> {
  if (!isNativeApp()) return
  await SecureToken.removeToken({
    key: tokenKeyForOrigin(serverOrigin),
  })
}
