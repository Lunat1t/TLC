import assert from 'node:assert/strict'
import test from 'node:test'
import { CLASS_LANES, NEAR_RANK_POINTS, layoutClassRibbon } from '../src/lib/class-ribbon.ts'

test('ученики встают на ленту по очкам, ниже всех первыми', () => {
  const markers = layoutClassRibbon([
    { id: 'b', name: 'Бек', points: 120 },
    { id: 'a', name: 'Алия', points: 10 },
    { id: 'c', name: 'Дана', points: 0 },
  ])
  assert.deepEqual(markers.map((m) => m.id), ['c', 'a', 'b'])
  assert.deepEqual(markers.map((m) => m.segment), [0, 0, 3])
  assert.deepEqual(markers.map((m) => m.lane), [0, 1, 2])
  assert.equal(markers[1].fraction, 10 / 35)
  assert.equal(markers[2].fraction, (120 - 110) / (150 - 110))
})

test('ученик почти у следующего ранга подсвечивается', () => {
  const markers = layoutClassRibbon([
    { id: 'a', name: 'А', points: 35 - NEAR_RANK_POINTS },
    { id: 'b', name: 'Б', points: 35 - NEAR_RANK_POINTS - 1 },
    { id: 'c', name: 'В', points: 300 },
  ])
  const byId = Object.fromEntries(markers.map((m) => [m.id, m]))
  assert.equal(byId.a.near, true)
  assert.equal(byId.a.pointsToNext, NEAR_RANK_POINTS)
  assert.equal(byId.b.near, false)
  assert.equal(byId.c.near, false)
  assert.equal(byId.c.pointsToNext, null)
  assert.equal(byId.c.rank, 7)
})

test('полученный ранг выше ранга по очкам ставит ученика у его порога', () => {
  const [marker] = layoutClassRibbon([{ id: 'a', name: 'А', points: 5, rank: 4 }])
  assert.equal(marker.rank, 4)
  assert.equal(marker.segment, 4)
  assert.equal(marker.fraction, 0)
  assert.equal(marker.points, 5)
})

test('подписи чередуются по высотам', () => {
  const markers = layoutClassRibbon(Array.from({ length: 7 }, (_, i) => ({ id: String(i), name: String(i), points: i * 10 })))
  assert.deepEqual(markers.map((m) => m.lane), [0, 1, 2, 0, 1, 2, 0].map((x) => x % CLASS_LANES))
})
