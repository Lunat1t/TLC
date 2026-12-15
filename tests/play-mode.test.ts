import assert from 'node:assert/strict'
import test from 'node:test'
import { DEFAULT_PLAY_MODE, PLAY_MODES, PLAY_MODE_KEY, isPlayMode, playModeTitle, readPlayMode, savePlayMode } from '../src/lib/play-mode.ts'
import { buildDeck } from '../src/lib/deck.ts'
import type { RoadmapCard } from '../src/lib/roadmap.ts'

test('modes are the glory road, free instructions and missions; unknown saved values fall back to the first', () => {
  assert.deepEqual(PLAY_MODES.map((m) => m.id), ["glory-road", "free-instructions", "missions"])
  assert.equal(readPlayMode({ getItem: () => "free-instructions" }), "free-instructions")
  assert.equal(playModeTitle(DEFAULT_PLAY_MODE), 'Путь к прайму')
  assert.equal(isPlayMode('glory-road'), true)
  assert.equal(isPlayMode('battle'), false)
  assert.equal(readPlayMode({ getItem: () => 'battle' }), DEFAULT_PLAY_MODE)
  assert.equal(readPlayMode({ getItem: () => { throw new Error('closed') } }), DEFAULT_PLAY_MODE)
  assert.equal(readPlayMode(null), DEFAULT_PLAY_MODE)
})

test('the chosen mode is saved under its own key and a closed storage is ignored', () => {
  const saved: Record<string, string> = {}
  savePlayMode({ setItem: (k, v) => { saved[k] = v } }, 'glory-road')
  assert.deepEqual(saved, { [PLAY_MODE_KEY]: 'glory-road' })
  savePlayMode({ setItem: () => { throw new Error('closed') } }, 'glory-road')
})

function card(id: string, rankIndex: number, slug: string | null, points = 2): RoadmapCard {
  return { id, kit: 'spike', rankIndex, position: 0, instructionId: slug ? `i-${id}` : null, instructionSlug: slug, title: `Робот ${id}`, summary: '', coverAssetId: null, hasPdf: true, mechanicsPoints: points, logicPoints: 0, creativityPoints: 0 }
}

test('deck holds unlocked robots with an instruction and counts the locked ones', () => {
  const cards = [card('a', 0, 'a'), card('b', 0, null), card('c', 0, 'c'), card('d', 1, 'd'), card('e', 2, 'e')]
  const fresh = buildDeck('spike', cards, {}, 0)
  assert.deepEqual(fresh.cards.map((c) => c.card.id), ['a', 'c'])
  assert.deepEqual(fresh.cards.map((c) => c.completed), [false, false])
  assert.equal(fresh.locked, 2)
  // Зачёт набирает очки яруса, и следующий ранг открывает свои карточки.
  const grown = buildDeck('spike', cards, { a: { mechanicsDone: true, logicDone: false, creativityDone: false } }, 0)
  assert.deepEqual(grown.cards.map((c) => c.card.id), ['a', 'c', 'd'])
  assert.equal(grown.cards[0].completed, true)
  assert.equal(grown.locked, 1)
})
