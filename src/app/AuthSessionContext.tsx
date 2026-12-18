import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { AccountUser } from './AccountContext'
import {
  clearSessionHint,
  readSessionHint,
  writeSessionHint,
} from './redirectGuard'
import { apiRequest, ApiRequestError } from '../lib/api'

export type WebAuthStatus = 'checking' | 'unauthenticated' | 'authenticated' | 'error'

export interface WebSessionContextValue {
  status: WebAuthStatus
  user: AccountUser | null
  hasSessionHint: boolean
  error: string
  markAuthenticated: (account: AccountUser) => void
  markLoggedOut: () => void
  retrySessionCheck: () => void
}

const WebSessionContext = createContext<WebSessionContextValue | null>(null)

export function WebSessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<WebAuthStatus>('checking')
  const [user, setUser] = useState<AccountUser | null>(null)
  const [error, setError] = useState('')
  const [hasSessionHint, setHasSessionHint] = useState<boolean>(() =>
    readSessionHint(),
  )
  const requestIdRef = useRef(0)

  const checkSession = useCallback(async () => {
    const reqId = ++requestIdRef.current
    setStatus('checking')
    setError('')
    try {
      const account = await apiRequest<AccountUser>('/api/session')
      if (reqId !== requestIdRef.current) return
      writeSessionHint()
      setHasSessionHint(true)
      setUser({ ...account, mode: 'cloud' })
      setStatus('authenticated')
    } catch (cause) {
      if (reqId !== requestIdRef.current) return
      if (cause instanceof ApiRequestError && cause.status === 401) {
        clearSessionHint()
        setHasSessionHint(false)
        setUser(null)
        setStatus('unauthenticated')
        return
      }
      setError(cause instanceof Error ? cause.message : '无法连接服务端')
      setStatus('error')
    }
  }, [])

  useEffect(() => {
    void checkSession()
    return () => {
      // Invalidate any in-flight request on unmount
      requestIdRef.current += 1
    }
  }, [checkSession])

  const markAuthenticated = useCallback((account: AccountUser) => {
    requestIdRef.current += 1
    writeSessionHint()
    setHasSessionHint(true)
    setError('')
    setUser({ ...account, mode: 'cloud' })
    setStatus('authenticated')
  }, [])

  const markLoggedOut = useCallback(() => {
    requestIdRef.current += 1
    clearSessionHint()
    setHasSessionHint(false)
    setError('')
    setUser(null)
    setStatus('unauthenticated')
  }, [])

  return (
    <WebSessionContext.Provider
      value={{
        status,
        user,
        hasSessionHint,
        error,
        markAuthenticated,
        markLoggedOut,
        retrySessionCheck: () => void checkSession(),
      }}
    >
      {children}
    </WebSessionContext.Provider>
  )
}

export function useWebSession() {
  const value = useContext(WebSessionContext)
  if (!value) throw new Error('Web 会话上下文不可用')
  return value
}
