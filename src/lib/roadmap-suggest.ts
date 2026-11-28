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

/** Стартовые очки ранга: сложнее робот, больше награда. Учитель потом правит в таблице. */
export function suggestedPoints(rankIndex: number) {
  return {
    mechanicsPoints: 1 + Math.floor(rankIndex / 2),
    logicPoints: 1 + Math.floor(rankIndex / 3),
    creativityPoints: 0,
  }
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
