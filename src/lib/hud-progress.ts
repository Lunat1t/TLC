import { computeRibbon } from "@/lib/rank-scale"
import type { RoadmapStatePayload } from "@/lib/roadmap-client"

export interface HudProgress {
  rank: number
  points: number
  /** Очков до следующего ранга; null — выше ранга нет. */
  nextThreshold: number | null
  /** Доля полоски от 0 до 1. */
  fill: number
}

/** Ранг и очки для мини-полоски в углу экрана: очки всех наборов складываются, как на ленте рангов. */
export function pickHudProgress(payload: RoadmapStatePayload | null, knowledgePoints = 0): HudProgress | null {
  if (!payload) return null
  const ribbon = computeRibbon(payload.cards, payload.progress, payload.savedRanks, knowledgePoints)
  return { rank: ribbon.rank, points: ribbon.markerPoints, nextThreshold: ribbon.nextThreshold, fill: ribbon.fill }
}
