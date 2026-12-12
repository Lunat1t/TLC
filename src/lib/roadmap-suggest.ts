import { rankNames } from "./student-level.ts"

export interface PageItem {
  id: string
  pages: number | null
}

export interface SuggestedPlacement {
  id: string
  rankIndex: number
  mechanicsPoints: number
  logicPoints: number
  creativityPoints: number
}

/**
 * Стартовые очки робота по рангу: механика и логика, творчество 0. Сложнее робот, больше награда:
 * 10, 15, 20, 30, 40, 50, 65 и 80 очков на робота от Железа до Прайма. Учитель потом правит в таблице.
 * На скорость роста ранга общая сумма не влияет: порог считается долей от очков самого ранга.
 */
const POINTS_BY_RANK = [
  { mechanicsPoints: 5, logicPoints: 5 },
  { mechanicsPoints: 10, logicPoints: 5 },
  { mechanicsPoints: 15, logicPoints: 5 },
  { mechanicsPoints: 20, logicPoints: 10 },
  { mechanicsPoints: 25, logicPoints: 15 },
  { mechanicsPoints: 30, logicPoints: 20 },
  { mechanicsPoints: 40, logicPoints: 25 },
  { mechanicsPoints: 50, logicPoints: 30 },
] as const

export function suggestedPoints(rankIndex: number) {
  const points = POINTS_BY_RANK[Math.max(0, Math.min(POINTS_BY_RANK.length - 1, Math.trunc(rankIndex) || 0))]
  return { ...points, creativityPoints: 0 }
}

/**
 * Предлагает ранг по числу страниц инструкции. Роботов набора сортируют по страницам и делят на
 * равные части по числу рангов: меньше страниц, ниже ранг. Одинаковые значения получают один ранг.
 * Инструкции без числа страниц не попадают в результат. Результат идёт от простых к сложным.
 */
export function suggestPlacements(items: PageItem[], rankCount = rankNames.length): SuggestedPlacement[] {
  const sorted = items
    .filter((item): item is { id: string; pages: number } => typeof item.pages === "number" && item.pages > 0)
    .sort((a, b) => a.pages - b.pages || a.id.localeCompare(b.id))
  const total = sorted.length
  const result: SuggestedPlacement[] = []
  let start = 0
  while (start < total) {
    let end = start
    while (end < total && sorted[end].pages === sorted[start].pages) end += 1
    const middle = (start + end - 1) / 2
    const rankIndex = Math.min(rankCount - 1, Math.floor((middle / total) * rankCount))
    for (let i = start; i < end; i += 1) {
      result.push({ id: sorted[i].id, rankIndex, ...suggestedPoints(rankIndex) })
    }
    start = end
  }
  return result
}
