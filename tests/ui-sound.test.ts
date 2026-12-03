import assert from 'node:assert/strict'
import test from 'node:test'
import { UI_SOUNDS, UI_SOUND_VOLUME, setSoundsEnabled, soundsEnabled } from '../src/lib/ui-sound.ts'

function memoryStorage() {
  const data = new Map<string, string>()
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) }
}

test('interface sounds are on by default and can be switched off on the device', () => {
  const storage = memoryStorage()
  assert.equal(soundsEnabled(storage), true)
  setSoundsEnabled(false, storage)
  assert.equal(soundsEnabled(storage), false)
  setSoundsEnabled(true, storage)
  assert.equal(soundsEnabled(storage), true)
  assert.equal(soundsEnabled(null), true)
})

test('interface sounds stay short and quiet', () => {
  assert.ok(UI_SOUND_VOLUME <= 0.08)
  for (const [name, notes] of Object.entries(UI_SOUNDS)) {
    const end = Math.max(...notes.map(([, start, duration]) => start + duration))
    assert.ok(end <= 0.3, `звук ${name} длиннее 0,3 с`)
  }
})
