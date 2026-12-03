import assert from 'node:assert/strict'
import test from 'node:test'
import nextConfig from '../next.config.mjs'

test('every page forbids framing by other sites and plugins', async () => {
  const rules = await nextConfig.headers()
  const all = rules.find((rule: { source: string }) => rule.source === '/(.*)')
  assert.ok(all, 'a rule for all paths')
  const value = (key: string) => all.headers.find((header: { key: string }) => header.key === key)?.value
  const csp = value('Content-Security-Policy')
  assert.match(csp, /frame-ancestors 'self'/)
  assert.match(csp, /object-src 'none'/)
  assert.match(csp, /base-uri 'self'/)
  assert.equal(value('X-Frame-Options'), 'SAMEORIGIN')
})
