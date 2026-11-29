import type { KitRoadmapState } from "./roadmap.ts"

/**
 * Полоска опыта под выбранным рангом. Она ведёт к следующему рангу (у последнего — к нему самому):
 * target — сколько опыта для него нужно (null, пока этот ранг пуст), scale — сколько опыта занимает вся полоска.
 */
export function rankXp(
  state: Pick<KitRoadmapState, "tiers" | "unlockedRank" | "totalPoints">,
  rankIndex: number
): { target: number | null; scale: number | null; passed: boolean } {
  const goal = state.tiers[rankIndex + 1] ?? state.tiers[rankIndex]
  const target = goal.tierConfigured ? goal.threshold : null
  const passed = rankIndex < state.unlockedRank
  // Пройденный ранг заполнен целиком; иначе доля совпадает с числами «10 / 21» и с картой.
  const scale = passed ? Math.max(1, state.totalPoints) : target === null ? null : Math.max(1, target, state.totalPoints)
  return { target, scale, passed }
}
