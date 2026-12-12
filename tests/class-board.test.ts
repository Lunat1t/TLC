import assert from 'node:assert/strict'
import test from 'node:test'
import { buildLeaderboard } from '../src/lib/class-board.ts'

test('таблица лидеров: больше очков выше, у равных общее место', () => {
  const rows = buildLeaderboard([
    { id: 'a', name: 'Алия', points: 100 },
    { id: 'b', name: 'Бек', points: 250 },
    { id: 'c', name: 'Дана', points: 100 },
    { id: 'd', name: 'Ерлан', points: 0 },
  ])
  assert.deepEqual(rows.map((r) => [r.entry.id, r.place]), [['b', 1], ['a', 2], ['c', 2], ['d', 4]])
})

test('пустой класс даёт пустую таблицу', () => {
  assert.deepEqual(buildLeaderboard([]), [])
})
