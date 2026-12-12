import assert from 'node:assert/strict'
import test from 'node:test'
import { groupSeasons, parseSeasonArchive } from '../src/lib/seasons.ts'

const row = (id: number, label: string, student: string, closed: string, robots: number, knowledge: number, rank = 0) => ({
  id, label, student_id: student, nickname: student, closed_at: closed, robot_points: robots, knowledge_points: knowledge, rank,
})

test('архив сезонов разбирается, лишнее отбрасывается', () => {
  const entries = parseSeasonArchive([row(1, 'Осень', 'a', '2026-12-12T10:00:00Z', 100, 20, 2), { id: 2 }, 'мусор', null])
  assert.equal(entries.length, 1)
  assert.deepEqual(entries[0], {
    id: 1, label: 'Осень', studentId: 'a', nickname: 'a', closedAt: '2026-12-12T10:00:00Z',
    robotPoints: 100, knowledgePoints: 20, points: 120, rank: 2,
  })
  assert.deepEqual(parseSeasonArchive(null), [])
})

test('записи одного сезона собираются вместе, внутри по очкам, сезоны новые сверху', () => {
  const groups = groupSeasons(parseSeasonArchive([
    row(1, 'Осень', 'a', '2026-12-12T10:00:10Z', 10, 0),
    row(2, 'Осень', 'b', '2026-12-12T10:00:30Z', 50, 5),
    row(3, 'Весна', 'a', '2027-05-01T09:00:00Z', 5, 0),
  ]))
  assert.deepEqual(groups.map((g) => g.label), ['Весна', 'Осень'])
  assert.deepEqual(groups[1].entries.map((e) => e.studentId), ['b', 'a'])
})
