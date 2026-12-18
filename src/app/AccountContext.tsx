import { createContext, useContext } from 'react'

export interface AccountUser {
  id: string
  username: string
  isOwner: boolean
  canManageBackups?: boolean
  mode?: 'cloud' | 'local'
}

export interface NativeCloudLoginInput {
  serverOrigin: string
  email: string
  password: string
  mergeLocalData: boolean
  registerCode?: string
}

export interface AccountContextValue {
  user: AccountUser
  logout: () => Promise<void>
  serverOrigin?: string | null
  connectNativeCloud?: (input: NativeCloudLoginInput) => Promise<void>
  reauthNativeCloud?: (password: string) => Promise<void>
}

export const AccountContext = createContext<AccountContextValue | null>(null)

export function useAccount() {
  const value = useContext(AccountContext)
  if (!value) throw new Error('账号上下文不可用')
  return value
}
