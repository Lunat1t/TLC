import assert from 'node:assert/strict'
import test from 'node:test'
import { COVER_TONES, coverKey, coverSvg, coverTone } from '../src/lib/instructions/cover-tone.ts'

test('cover colour follows the build number, so title and slug match', () => {
  assert.equal(coverKey('Раптор (0340)'), '0340')
  assert.equal(coverKey('spike-prime-0340'), '0340')
  assert.equal(coverTone('Раптор (0340)'), coverTone('spike-prime-0340'))
  assert.equal(coverKey('без номера'), 'без номера')
})

test('neighbouring builds get different colours', () => {
  const tones = new Set(['0339', '0340', '0341', '0342', '0343', '0344'].map(coverTone))
  assert.ok(tones.size >= 3, 'соседние карточки должны отличаться цветом')
  for (const tone of tones) assert.ok(COVER_TONES.includes(tone))
})

test('cover svg never contains the seed text', () => {
  const svg = coverSvg('<script>alert(1)</script> (0001)')
  assert.ok(svg.startsWith('<svg'))
  assert.ok(!svg.includes('script'))
})
