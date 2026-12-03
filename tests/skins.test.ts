import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { DEFAULT_SKIN, SKINS, cleanSkin, skinForPage } from '../src/lib/skins.ts'

test('unknown or missing theme falls back to the default notebook', () => {
  assert.equal(DEFAULT_SKIN, 'pocket')
  assert.equal(cleanSkin(undefined), 'pocket')
  assert.equal(cleanSkin('dark'), 'pocket')
  assert.equal(cleanSkin(42), 'pocket')
  assert.equal(cleanSkin('teal'), 'teal')
})

test('theme colors only pages with the panel; editor keeps the notebook', () => {
  assert.equal(skinForPage('pink', true), 'pink')
  assert.equal(skinForPage('pink', false), 'pocket')
  assert.equal(skinForPage('nope', true), 'pocket')
})

test('every theme has its colors in theme.css', () => {
  const css = readFileSync(new URL('../src/app/theme.css', import.meta.url), 'utf8')
  for (const skin of SKINS) {
    assert.ok(css.includes(`[data-skin="${skin.id}"]`), `нет цветов для темы ${skin.id}`)
  }
  assert.equal(new Set(SKINS.map((skin) => skin.id)).size, SKINS.length)
})
