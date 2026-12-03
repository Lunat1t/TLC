import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { buildContentSecurityPolicy, createNonce, isAndroidWebView } from '../src/lib/csp.ts'

const directive = (csp: string, name: string) => csp.split('; ').find((part) => part.startsWith(`${name} `)) ?? ''

test('browser pages run only scripts with this response nonce', () => {
  const csp = buildContentSecurityPolicy({ nonce: 'abc123', supabaseUrl: 'https://proj.supabase.co' })
  const scripts = directive(csp, 'script-src')
  assert.match(scripts, /'nonce-abc123'/)
  assert.match(scripts, /'strict-dynamic'/)
  assert.match(scripts, /'wasm-unsafe-eval'/)
  assert.doesNotMatch(scripts, /'unsafe-inline'|'unsafe-eval'/)
  assert.match(directive(csp, 'connect-src'), /https:\/\/proj\.supabase\.co wss:\/\/proj\.supabase\.co/)
  for (const part of ["object-src 'none'", "base-uri 'self'", "frame-ancestors 'self'", "default-src 'self'"]) {
    assert.ok(csp.includes(part), part)
  }
})

test('the Android app keeps inline scripts for the Capacitor bridge, other limits stay', () => {
  const csp = buildContentSecurityPolicy({ nonce: 'abc123', allowInlineScripts: true })
  const scripts = directive(csp, 'script-src')
  assert.match(scripts, /'unsafe-inline'/)
  // С nonce браузер игнорирует 'unsafe-inline', поэтому для приложения nonce не ставится.
  assert.doesNotMatch(scripts, /nonce-|strict-dynamic/)
  assert.ok(csp.includes("frame-ancestors 'self'"))
  assert.ok(csp.includes("object-src 'none'"))
})

test('Android WebView is recognised by the wv marker, regular Chrome is not', () => {
  assert.equal(isAndroidWebView('Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A; wv) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36'), true)
  assert.equal(isAndroidWebView('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36'), false)
  assert.equal(isAndroidWebView('Mozilla/5.0 (X11; Linux x86_64) Chrome/131 Safari/537.36'), false)
  assert.equal(isAndroidWebView(null), false)
})

test('dev mode allows eval for hot reload only', () => {
  assert.match(directive(buildContentSecurityPolicy({ nonce: 'n', dev: true }), 'script-src'), /'unsafe-eval'/)
})

test('nonces are random and the layout passes the nonce to its inline script', () => {
  const a = createNonce(), b = createNonce()
  assert.notEqual(a, b)
  assert.equal(Buffer.from(a, 'base64').length, 16)
  const layout = readFileSync(new URL('../src/app/layout.tsx', import.meta.url), 'utf8')
  assert.ok(layout.includes('(await headers()).get("x-nonce")'))
  assert.ok(layout.includes('nonce={nonce}'))
  const middleware = readFileSync(new URL('../src/middleware.ts', import.meta.url), 'utf8')
  assert.ok(middleware.includes('headers.set("x-nonce", nonce)'))
  assert.ok(middleware.includes('response.headers.set("Content-Security-Policy", csp)'))
})
