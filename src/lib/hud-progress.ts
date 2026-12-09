import { mapKits } from "@/lib/map-kits"
import { computeKitRoadmapState, type RoadmapKitId } from "@/lib/roadmap"
import type { RoadmapStatePayload } from "@/lib/roadmap-client"

export interface HudProgress {
  kit: RoadmapKitId
  rank: number
  points: number
  /** Очков до следующего ранга; null — выше ранга нет. */
  nextThreshold: number | null
  /** Доля полоски от 0 до 1. */
  fill: number
}

/**
 * Ранг и очки для мини-полоски в углу экрана. Берётся набор с самым высоким рангом,
 * при равенстве — с большим числом очков: ученик видит свой лучший результат.
 */
export function pickHudProgress(payload: RoadmapStatePayload | null): HudProgress | null {
  if (!payload) return null
  let best: HudProgress | null = null
  for (const kit of mapKits) {
    const state = computeKitRoadmapState(kit.id, payload.cards, payload.progress, payload.savedRanks[kit.id] ?? 0)
    const scale = Math.max(state.nextThreshold ?? 0, state.totalPoints, 1)
    const item: HudProgress = {
      kit: kit.id,
      rank: state.unlockedRank,
      points: state.totalPoints,
      nextThreshold: state.nextThreshold,
      fill: Math.min(1, state.totalPoints / scale),
    }
    if (!best || item.rank > best.rank || (item.rank === best.rank && item.points > best.points)) best = item
  }
  return best
}
