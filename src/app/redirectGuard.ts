const SESSION_HINT_KEY = 'karma_loop_session_hint'

export const PROTECTED_ROUTE_PREFIXES = [
  '/today',
  '/habits',
  '/records',
  '/timeline',
  '/shop',
  '/settings',
] as const

export function isProtectedPath(pathname: string): boolean {
  const normalized = pathname.replace(/\/+$/, '') || '/'
  return PROTECTED_ROUTE_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`),
  )
}

/**
 * LAND-ROUTE-002: Allowlist-based safe internal redirect validator.
 * Rejects protocol-relative URLs, backslashes, encoded path tricks,
 * traversal segments, external origins, and auth-page loops while
 * preserving valid query parameters and hash fragments.
 */
export function sanitizeRedirectPath(raw: string | null | undefined): string {
  if (!raw) return '/today'
  const trimmed = raw.trim()
  if (!trimmed || !trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return '/today'
  }
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) {
    return '/today'
  }

  const pathPart = trimmed.split(/[?#]/, 1)[0] ?? ''
  if (
    pathPart.includes('\\') ||
    /%2f|%5c|%00|%2e/i.test(pathPart) ||
    pathPart.includes('..') ||
    pathPart.includes('//')
  ) {
    return '/today'
  }

  let parsed: URL
  try {
    parsed = new URL(trimmed, 'https://karma.local')
  } catch {
    return '/today'
  }

  if (parsed.origin !== 'https://karma.local') {
    return '/today'
  }

  const normalizedPath = parsed.pathname.replace(/\/+$/, '') || '/'
  if (normalizedPath === '/login' || normalizedPath === '/register') {
    return '/today'
  }

  if (!isProtectedPath(normalizedPath)) {
    return '/today'
  }

  return `${parsed.pathname}${parsed.search}${parsed.hash}`
}

export function buildLoginRedirectUrl(pathname: string, search: string): string {
  const safeTarget = sanitizeRedirectPath(`${pathname}${search}`)
  return `/login?redirect=${encodeURIComponent(safeTarget)}`
}

export function readSessionHint(): boolean {
  try {
    return window.localStorage.getItem(SESSION_HINT_KEY) === '1'
  } catch {
    return false
  }
}

export function writeSessionHint(): void {
  try {
    window.localStorage.setItem(SESSION_HINT_KEY, '1')
  } catch {
    /* Ignore storage write failures in restricted environments. */
  }
}

export function clearSessionHint(): void {
  try {
    window.localStorage.removeItem(SESSION_HINT_KEY)
  } catch {
    /* Ignore storage remove failures in restricted environments. */
  }
}
