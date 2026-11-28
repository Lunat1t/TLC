import assert from "node:assert/strict"
import test from "node:test"
import { suggestPlacements, suggestedPoints } from "../src/lib/roadmap-suggest.ts"
import {
  changedRows,
  instructionCode,
  parsePlacementText,
  parseRank,
  placementOf,
  placementProblem,
  placementsFromCards,
  placementsToText,
  toBulkItems,
  type Placement,
  type TableRow,
} from "../src/lib/roadmap-table.ts"
import type { RoadmapCard } from "../src/lib/roadmap.ts"

function row(code: string, pages: number | null): TableRow {
  return { id: `id-${code}`, slug: `spike-prime-${code}`, title: `Робот (${code})`, code, pages }
}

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

test("suggestedPoints растут с рангом и всегда дают хотя бы одно очко", () => {
  assert.deepEqual(suggestedPoints(0), { mechanicsPoints: 1, logicPoints: 1, creativityPoints: 0 })
  assert.deepEqual(suggestedPoints(7), { mechanicsPoints: 4, logicPoints: 3, creativityPoints: 0 })
  for (let rank = 0; rank < 8; rank += 1) {
    const p = suggestedPoints(rank)
    assert.ok(p.mechanicsPoints + p.logicPoints + p.creativityPoints >= 1)
  }
})

test("instructionCode берёт номер из названия или слага", () => {
  assert.equal(instructionCode("Конвейер (0235)", "x"), "0235")
  assert.equal(instructionCode("Конвейер", "ev3-0007"), "0007")
  assert.equal(instructionCode("Конвейер", "slug"), null)
})

test("parseRank понимает название, число 1–8, римскую цифру и пусто", () => {
  assert.equal(parseRank("Железо"), 0)
  assert.equal(parseRank(" алмаз "), 4)
  assert.equal(parseRank("прайм"), 7)
  assert.equal(parseRank("3"), 2)
  assert.equal(parseRank("VIII"), 7)
  assert.equal(parseRank(""), null)
  assert.equal(parseRank("—"), null)
  assert.equal(parseRank("9"), undefined)
  assert.equal(parseRank("король"), undefined)
})

test("changedRows и toBulkItems: отправляются только изменённые, простые роботы первыми", () => {
  const rows = [row("0001", 120), row("0002", 20), row("0003", 60)]
  const cards = [{
    id: "c1", kit: "spike", rankIndex: 1, position: 0, instructionId: "id-0003", instructionSlug: null,
    title: "t", summary: "", coverAssetId: null, hasPdf: true, mechanicsPoints: 2, logicPoints: 1, creativityPoints: 0,
  }] as RoadmapCard[]
  const saved = placementsFromCards(cards, "spike")
  assert.deepEqual(changedRows(rows, saved, saved), [])
  const draft: Record<string, Placement> = {
    ...saved,
    "id-0001": { rankIndex: 4, mechanics: 3, logic: 2, creativity: 0 },
    "id-0002": { rankIndex: 0, mechanics: 1, logic: 1, creativity: 0 },
    "id-0003": { rankIndex: null, mechanics: 2, logic: 1, creativity: 0 },
  }
  const changed = changedRows(rows, saved, draft)
  assert.equal(changed.length, 3)
  const items = toBulkItems(changed, draft)
  assert.deepEqual(items.map((item) => item.instruction_id), ["id-0002", "id-0003", "id-0001"])
  assert.equal(items[1].rank_index, null)
  assert.equal(items[1].mechanics_points, 0)
  assert.equal(items[2].rank_index, 4)
})

test("placementProblem отклоняет карточку без очков и очки вне 0–20", () => {
  assert.equal(placementProblem({ rankIndex: null, mechanics: 0, logic: 0, creativity: 0 }), null)
  assert.ok(placementProblem({ rankIndex: 2, mechanics: 0, logic: 0, creativity: 0 }))
  assert.ok(placementProblem({ rankIndex: 2, mechanics: 21, logic: 0, creativity: 0 }))
  assert.ok(placementProblem({ rankIndex: 2, mechanics: 1.5, logic: 0, creativity: 0 }))
  assert.equal(placementProblem({ rankIndex: 2, mechanics: 1, logic: 0, creativity: 0 }), null)
})

test("экспорт и вставка таблицы возвращают те же значения", () => {
  const rows = [row("0001", 10), row("0002", null)]
  const draft: Record<string, Placement> = {
    "id-0001": { rankIndex: 2, mechanics: 3, logic: 1, creativity: 0 },
  }
  const text = placementsToText(rows, draft)
  assert.equal(text.split("\n")[0], "Номер\tНазвание\tСтраниц\tРанг\tМеханика\tЛогика\tТворчество")
  const parsed = parsePlacementText(text, rows, {})
  assert.deepEqual(parsed.problems, [])
  assert.equal(parsed.applied, 2)
  assert.deepEqual(parsed.placements["id-0001"], draft["id-0001"])
  assert.equal(placementOf(parsed.placements, "id-0002").rankIndex, null)
})

test("parsePlacementText: заголовок, разделитель «;», номера и ошибки", () => {
  const rows = [row("0001", 10), row("0002", 20)]
  const text = ["Ранг;Номер;Логика", "Золото;0001;2", "Серебро;spike-prime-0002;", "Король;0001;1", "Железо;9999;1"].join("\n")
  const parsed = parsePlacementText(text, rows, {})
  assert.equal(parsed.applied, 2)
  assert.equal(parsed.problems.length, 2)
  assert.equal(parsed.placements["id-0001"].rankIndex, 3)
  assert.equal(parsed.placements["id-0001"].logic, 2)
  assert.equal(parsed.placements["id-0001"].mechanics, 1)
  assert.equal(parsed.placements["id-0002"].rankIndex, 2)
  assert.equal(parsed.problems[0].startsWith("Строка 4"), true)
})

test("parsePlacementText: ранг без очков не должен давать нулевую карточку", () => {
  const rows = [row("0001", 10)]
  const parsed = parsePlacementText("0001\tx\t\tРубин\t0\t0\t0", rows, {})
  assert.equal(parsed.applied, 0)
  assert.equal(parsed.problems.length, 1)
})
