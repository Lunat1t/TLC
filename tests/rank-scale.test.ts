import assert from 'node:assert/strict'
import test from 'node:test'
import { RANK_THRESHOLDS, computeRibbon, rankForPoints } from '../src/lib/rank-scale.ts'
import type { RoadmapCard } from '../src/lib/roadmap.ts'

function card(id: string, kit: 'ev3' | 'spike', rankIndex: number, position: number, m: number, l = 0, c = 0): RoadmapCard {
  return {
    id, kit, rankIndex, position, instructionId: null, instructionSlug: null, title: id, summary: '',
    coverAssetId: null, hasPdf: false, mechanicsPoints: m, logicPoints: l, creativityPoints: c,
  }
}

test('ранг по очкам берётся с порогов общей шкалы', () => {
  assert.equal(rankForPoints(0), 0)
  assert.equal(rankForPoints(6), 0)
  assert.equal(rankForPoints(7), 1)
  assert.equal(rankForPoints(29), 3)
  assert.equal(rankForPoints(30), 4)
  assert.equal(rankForPoints(55), 7)
  assert.equal(rankForPoints(999), 7)
  assert.equal(rankForPoints(Number.NaN), 0)
  assert.deepEqual([...RANK_THRESHOLDS], [0, 7, 14, 22, 30, 38, 46, 55])
})

test('очки EV3 и SPIKE складываются в одну ленту', () => {
  const cards = [card('a', 'ev3', 0, 0, 2, 1), card('b', 'spike', 0, 1, 3), card('c', 'spike', 1, 0, 4)]
  const ribbon = computeRibbon(cards, {
    a: { mechanicsDone: true, logicDone: true },
    b: { mechanicsDone: true },
    c: { mechanicsDone: false },
  })
  assert.equal(ribbon.totalPoints, 6)
  assert.deepEqual(ribbon.builds.map((b) => [b.cardId, b.at]), [['a', 3], ['b', 6]])
  assert.equal(ribbon.rank, 0)
  assert.equal(ribbon.nextThreshold, 7)
})

test('полученный ранг не понижается, маркер не ниже его порога', () => {
  const ribbon = computeRibbon([card('a', 'ev3', 0, 0, 2)], { a: { mechanicsDone: true } }, { ev3: 0, spike: 4 })
  assert.equal(ribbon.computedRank, 0)
  assert.equal(ribbon.rank, 4)
  assert.equal(ribbon.markerPoints, 30)
  assert.equal(ribbon.totalPoints, 2)
  assert.equal(ribbon.nextThreshold, 38)
  assert.equal(ribbon.fill, 0)
})

test('на Прайме полоска полная', () => {
  const ribbon = computeRibbon([card('a', 'ev3', 0, 0, 20, 20, 20)], { a: { mechanicsDone: true, logicDone: true, creativityDone: true } })
  assert.equal(ribbon.rank, 7)
  assert.equal(ribbon.nextThreshold, null)
  assert.equal(ribbon.fill, 1)
})
