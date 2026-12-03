import assert from 'node:assert/strict'
import test from 'node:test'
import { COVER_ICON_COUNT, COVER_TONES, coverStyle } from '../src/lib/instructions/cover-tone.ts'

test('cover style is stable for one title and varies across titles', () => {
  assert.deepEqual(coverStyle('Раптор (0340)'), coverStyle('Раптор (0340)'))
  const titles = ['Шахтёр (0339)', 'Раптор (0340)', 'Бронтозавр (0341)', 'Самолёт (0342)', 'Краб (0343)', 'Вентилятор (0344)']
  const tones = new Set(titles.map((title) => coverStyle(title).tone))
  assert.ok(tones.size >= 3, 'соседние карточки должны отличаться цветом')
  for (const title of titles) {
    const { tone, icon } = coverStyle(title)
    assert.ok(COVER_TONES.includes(tone))
    assert.ok(icon >= 0 && icon < COVER_ICON_COUNT)
  }
})
