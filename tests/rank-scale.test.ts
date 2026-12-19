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
  assert.equal(rankForPoints(34), 0)
  assert.equal(rankForPoints(35), 1)
  assert.equal(rankForPoints(149), 3)
  assert.equal(rankForPoints(150), 4)
  assert.equal(rankForPoints(275), 7)
  assert.equal(rankForPoints(999), 7)
  assert.equal(rankForPoints(Number.NaN), 0)
  assert.deepEqual([...RANK_THRESHOLDS], [0, 35, 70, 110, 150, 190, 230, 275])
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
  assert.equal(ribbon.nextThreshold, 35)
})

test('ранг считается только по очкам, а не по прежним рангам из базы', () => {
  const ribbon = computeRibbon([card('a', 'ev3', 0, 0, 40)], { a: { mechanicsDone: true } })
  assert.equal(ribbon.totalPoints, 40)
  assert.equal(ribbon.rank, 1)
  assert.equal(ribbon.markerPoints, 40)
  assert.equal(ribbon.nextThreshold, 70)
  assert.equal(ribbon.fill, (40 - 35) / (70 - 35))
  assert.equal(computeRibbon([], {}).rank, 0)
})

test('на Прайме полоска полная', () => {
  const ribbon = computeRibbon([card('a', 'ev3', 0, 0, 100, 100, 100)], { a: { mechanicsDone: true, logicDone: true, creativityDone: true } })
  assert.equal(ribbon.rank, 7)
  assert.equal(ribbon.nextThreshold, null)
  assert.equal(ribbon.fill, 1)
})

test('очки навыков для карты ученика считаются по засчитанным частям', async () => {
  const { sumSkillPoints, pickHudProgress } = await import('../src/lib/hud-progress.ts')
  const cards = [card('a', 'ev3', 0, 0, 2, 1, 4), card('b', 'spike', 0, 1, 3)]
  const progress = { a: { mechanicsDone: true, creativityDone: true }, b: { logicDone: true } }
  assert.deepEqual(sumSkillPoints({ cards, progress }), { mechanics: 2, logic: 0, creativity: 4 })
  const hud = pickHudProgress({ cards, progress } as never, 7)
  assert.equal(hud?.knowledge, 7)
  assert.equal(hud?.points, 13)
})

test('цвет ID-карты: неизвестное значение даёт цвет по рангу, готовые цвета берут свой ранг', async () => {
  const { normalizeCardColor, cardColorRank } = await import('../src/lib/id-card-colors.ts')
  assert.equal(normalizeCardColor(undefined), 'rank')
  assert.equal(normalizeCardColor('#ff0000'), 'rank')
  assert.equal(normalizeCardColor('mint'), 'mint')
  assert.equal(cardColorRank('rank', 2), 2)
  assert.equal(cardColorRank('rank', null), null)
  assert.equal(cardColorRank('gold', 0), 3)
})
