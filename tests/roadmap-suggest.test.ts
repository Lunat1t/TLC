import assert from "node:assert/strict"
import test from "node:test"
import { suggestPlacements, suggestedPoints } from "../src/lib/roadmap-suggest.ts"

test("suggestPlacements делит роботов набора на равные части по числу страниц", () => {
  const items = Array.from({ length: 80 }, (_, i) => ({ id: `r${i}`, pages: i + 1 }))
  const result = suggestPlacements(items)
  assert.equal(result.length, 80)
  assert.equal(result[0].rankIndex, 0)
  assert.equal(result[79].rankIndex, 7)
  const sizes = new Array(8).fill(0)
  for (const item of result) sizes[item.rankIndex] += 1
  assert.deepEqual(sizes, new Array(8).fill(10))
  for (let i = 1; i < result.length; i += 1) assert.ok(result[i].rankIndex >= result[i - 1].rankIndex)
})

test("suggestPlacements: равные страницы дают один ранг, пустые страницы пропускаются", () => {
  const items = [
    { id: "a", pages: 50 }, { id: "b", pages: 50 }, { id: "c", pages: 50 }, { id: "d", pages: 50 },
    { id: "e", pages: null }, { id: "f", pages: 0 }, { id: "g", pages: 300 },
  ]
  const result = suggestPlacements(items)
  assert.deepEqual(result.map((item) => item.id).sort(), ["a", "b", "c", "d", "g"])
  const ranks = new Set(result.filter((item) => item.id !== "g").map((item) => item.rankIndex))
  assert.equal(ranks.size, 1)
  assert.ok((result.find((item) => item.id === "g")?.rankIndex ?? 0) > [...ranks][0])
  assert.deepEqual(suggestPlacements([]), [])
})

test("suggestedPoints растут со сложностью: 10, 15, 20, 30, 40, 50, 65 и 80 очков на робота", () => {
  assert.deepEqual(suggestedPoints(0), { mechanicsPoints: 5, logicPoints: 5, creativityPoints: 0 })
  assert.deepEqual(suggestedPoints(7), { mechanicsPoints: 50, logicPoints: 30, creativityPoints: 0 })
  const totals = [0, 1, 2, 3, 4, 5, 6, 7].map((rank) => {
    const p = suggestedPoints(rank)
    return p.mechanicsPoints + p.logicPoints + p.creativityPoints
  })
  assert.deepEqual(totals, [10, 15, 20, 30, 40, 50, 65, 80])
  assert.deepEqual(suggestedPoints(99), suggestedPoints(7))   // номер вне диапазона не ломает расчёт
  for (let rank = 0; rank < 8; rank += 1) assert.ok(suggestedPoints(rank).mechanicsPoints <= 100)
})
