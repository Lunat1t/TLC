import type { KitRoadmapState } from "./roadmap"

/**
 * Насколько закрашен отрезок пути от ранга `index` до следующего: 0–1.
 * Пройденные отрезки полные, текущий растёт вместе с очками.
 */
export function pathProgress(
  state: Pick<KitRoadmapState, "unlockedRank" | "totalPoints" | "currentFloor" | "nextThreshold">,
  index: number
): number {
  if (index < state.unlockedRank) return 1
  if (index > state.unlockedRank || state.nextThreshold === null) return 0
  const span = state.nextThreshold - state.currentFloor
  if (span <= 0) return 0
  return Math.max(0, Math.min(1, (state.totalPoints - state.currentFloor) / span))
}
