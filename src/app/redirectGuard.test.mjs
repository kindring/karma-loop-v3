import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  buildLoginRedirectUrl,
  isProtectedPath,
  sanitizeRedirectPath,
} from './redirectGuard.ts'

test('allows valid protected routes and preserves query parameters and hash', () => {
  assert.equal(sanitizeRedirectPath('/today'), '/today')
  assert.equal(sanitizeRedirectPath('/habits'), '/habits')
  assert.equal(sanitizeRedirectPath('/records'), '/records')
  assert.equal(sanitizeRedirectPath('/records/weekly'), '/records/weekly')
  assert.equal(
    sanitizeRedirectPath('/records?view=timeline&period=week'),
    '/records?view=timeline&period=week',
  )
  assert.equal(sanitizeRedirectPath('/timeline'), '/timeline')
  assert.equal(sanitizeRedirectPath('/shop#wishes'), '/shop#wishes')
  assert.equal(sanitizeRedirectPath('/settings?section=about'), '/settings?section=about')
})

test('rejects external URLs, protocol-relative URLs, and javascript schemes', () => {
  assert.equal(sanitizeRedirectPath('https://evil.com/today'), '/today')
  assert.equal(sanitizeRedirectPath('http://evil.com'), '/today')
  assert.equal(sanitizeRedirectPath('//evil.com/today'), '/today')
  assert.equal(sanitizeRedirectPath('///evil.com/today'), '/today')
  assert.equal(sanitizeRedirectPath('javascript:alert(1)'), '/today')
})

test('rejects backslashes, encoded slashes/backslashes, control chars, and traversal', () => {
  assert.equal(sanitizeRedirectPath('/\\evil.com'), '/today')
  assert.equal(sanitizeRedirectPath('/today\\..\\evil'), '/today')
  assert.equal(sanitizeRedirectPath('/%2f/evil.com'), '/today')
  assert.equal(sanitizeRedirectPath('/today/%5cevil'), '/today')
  assert.equal(sanitizeRedirectPath('/today/..'), '/today')
  assert.equal(sanitizeRedirectPath('/today/%2e%2e/admin'), '/today')
  assert.equal(sanitizeRedirectPath('/today\r\nSet-Cookie: a=b'), '/today')
})

test('rejects auth loops, public routes, and non-allowlisted paths', () => {
  assert.equal(sanitizeRedirectPath('/login'), '/today')
  assert.equal(sanitizeRedirectPath('/login?redirect=/habits'), '/today')
  assert.equal(sanitizeRedirectPath('/register'), '/today')
  assert.equal(sanitizeRedirectPath('/'), '/today')
  assert.equal(sanitizeRedirectPath('/about'), '/today')
  assert.equal(sanitizeRedirectPath('/today-evil'), '/today')
  assert.equal(sanitizeRedirectPath('/unknown'), '/today')
  assert.equal(sanitizeRedirectPath(''), '/today')
  assert.equal(sanitizeRedirectPath(null), '/today')
  assert.equal(sanitizeRedirectPath(undefined), '/today')
})

test('isProtectedPath matches allowlist prefixes accurately', () => {
  assert.equal(isProtectedPath('/today'), true)
  assert.equal(isProtectedPath('/records/weekly'), true)
  assert.equal(isProtectedPath('/settings/'), true)
  assert.equal(isProtectedPath('/'), false)
  assert.equal(isProtectedPath('/about'), false)
  assert.equal(isProtectedPath('/today-extra'), false)
})

test('buildLoginRedirectUrl encodes valid deep link and sanitizes invalid ones', () => {
  assert.equal(
    buildLoginRedirectUrl('/records', '?view=timeline'),
    '/login?redirect=%2Frecords%3Fview%3Dtimeline',
  )
  assert.equal(
    buildLoginRedirectUrl('//evil.com', ''),
    '/login?redirect=%2Ftoday',
  )
})
