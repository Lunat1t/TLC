import { mapKits } from "./map-kits.ts"
import { clampRankIndex, getRoadmapCardCoverUrl, type RoadmapCard, type RoadmapCardProgress, type RoadmapKitId } from "./roadmap.ts"

/**
 * Общая шкала рангов (очки в 5 раз крупнее прежних): очки всех наборов и «Знание» складываются, порог ранга задан числом и не зависит
 * от карточек набора. Порог ранга i лежит в RANK_THRESHOLDS[i], после Прайма лента ещё немного
 * продолжается до RANK_RIBBON_END.
 */
export const RANK_THRESHOLDS = [0, 35, 70, 110, 150, 190, 230, 275] as const
export const RANK_RIBBON_END = 300

export function rankForPoints(points: number): number {
  const safe = Number.isFinite(points) ? Math.max(0, points) : 0
  let rank = 0
  RANK_THRESHOLDS.forEach((threshold, index) => {
    if (safe >= threshold) rank = index
  })
  return rank
}

export interface RibbonBuild {
  cardId: string
  title: string
  kit: RoadmapKitId
  /** Очки, полученные за эту карточку. */
  points: number
  /** Сколько очков набрано к моменту, когда робот собран: положение метки на ленте. */
  at: number
  coverUrl: string | null
}

export interface RibbonState {
  /** Все очки ученика по всем наборам. */
  totalPoints: number
  /** Ранг по очкам, без учёта уже полученных. */
  computedRank: number
  /** Ранг с учётом полученных раньше: он не понижается. */
  rank: number
  /** Очки для положения маркера: не ниже порога полученного ранга. */
  markerPoints: number
  nextThreshold: number | null
  /** Доля пути до следующего ранга, от 0 до 1. */
  fill: number
  builds: RibbonBuild[]
}

function earnedPoints(card: RoadmapCard, progress: Partial<RoadmapCardProgress> | undefined): number {
  if (!progress) return 0
  return (
    (progress.mechanicsDone ? Math.max(0, card.mechanicsPoints) : 0) +
    (progress.logicDone ? Math.max(0, card.logicPoints) : 0) +
    (progress.creativityDone ? Math.max(0, card.creativityPoints) : 0)
  )
}

/**
 * Путь ученика по общей ленте. Времени зачёта в данных нет, поэтому собранные роботы идут
 * по порядку карты: ранг, позиция, набор, название.
 */
export function computeRibbon(
  cards: readonly RoadmapCard[],
  progress: Readonly<Record<string, Partial<RoadmapCardProgress>>>,
  savedRanks: Readonly<Partial<Record<RoadmapKitId, number>>> = {},
  /** Очки «Знания» за тесты в начале урока: идут в ту же копилку, что и сборка роботов. */
  knowledgePoints = 0
): RibbonState {
  const kitOrder = new Map<string, number>(mapKits.map((kit, index) => [kit.id, index]))
  const done = cards
    .map((card) => ({ card, points: earnedPoints(card, progress[card.id]) }))
    .filter((item) => item.points > 0)
    .sort(
      (a, b) =>
        a.card.rankIndex - b.card.rankIndex ||
        a.card.position - b.card.position ||
        (kitOrder.get(a.card.kit) ?? 0) - (kitOrder.get(b.card.kit) ?? 0) ||
        a.card.title.localeCompare(b.card.title, "ru") ||
        a.card.id.localeCompare(b.card.id)
    )

  let total = 0
  const builds: RibbonBuild[] = done.map(({ card, points }) => {
    total += points
    return {
      cardId: card.id,
      title: card.title,
      kit: card.kit,
      points,
      at: total,
      coverUrl: getRoadmapCardCoverUrl(card),
    }
  })

  const saved = Math.max(0, ...mapKits.map((kit) => clampRankIndex(Number(savedRanks[kit.id] ?? 0))))
  const bonus = Number.isFinite(knowledgePoints) ? Math.max(0, Math.trunc(knowledgePoints)) : 0
  total += bonus
  const computedRank = rankForPoints(total)
  const rank = Math.max(computedRank, Math.min(saved, RANK_THRESHOLDS.length - 1))
  const markerPoints = Math.max(total, RANK_THRESHOLDS[rank])
  const nextThreshold = rank < RANK_THRESHOLDS.length - 1 ? RANK_THRESHOLDS[rank + 1] : null
  const floor = RANK_THRESHOLDS[rank]
  const fill = nextThreshold === null ? 1 : Math.min(1, Math.max(0, (markerPoints - floor) / (nextThreshold - floor)))

  return { totalPoints: total, computedRank, rank, markerPoints, nextThreshold, fill, builds }
}
