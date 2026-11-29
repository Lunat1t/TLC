import { divisionStart, RANK_DIVISIONS, type KitRoadmapState } from "./roadmap.ts"

export interface RoadStep {
  rankIndex: number
  division: number
  label: string
  /** С какой суммы очков ступень получена; null, пока карта до неё не заполнена. */
  points: number | null
  status: "passed" | "current" | "locked"
  /** Насколько закрашен отрезок дороги до следующей ступени: 0–1. */
  filled: number
}

/** Дорога по всем ступеням: Железо 1, 2, 3, Бронза 1 и дальше. */
export function roadSteps(
  state: Pick<KitRoadmapState, "tiers" | "unlockedRank" | "division" | "totalPoints">
): RoadStep[] {
  const current = state.unlockedRank * RANK_DIVISIONS + state.division - 1
  const steps = state.tiers.flatMap((tier) =>
    Array.from({ length: RANK_DIVISIONS }, (_, i) => ({
      rankIndex: tier.rankIndex,
      division: i + 1,
      label: `${tier.rankName} ${i + 1}`,
      points: divisionStart(tier, i + 1),
    }))
  )
  return steps.map((step, index) => {
    const status = index < current ? "passed" : index === current ? "current" : "locked"
    const next = steps[index + 1]
    let filled = status === "passed" ? 1 : 0
    if (status === "current" && next && next.points !== null && step.points !== null && next.points > step.points) {
      filled = Math.max(0, Math.min(1, (state.totalPoints - step.points) / (next.points - step.points)))
    }
    return { ...step, status, filled }
  })
}

/** Что сказать ученику под выбранным рангом: свой ранг — ближайшая цель, чужой — пройден или как открыть. */
export function rankGoal(
  state: Pick<KitRoadmapState, "tiers" | "unlockedRank" | "totalPoints" | "nextStep">,
  rankIndex: number
): string {
  const tier = state.tiers[rankIndex]
  const robots = tier.cards.length === 0 ? "Роботы для этого ранга пока не добавлены." : `Роботов в ранге: ${tier.cards.length}.`
  if (rankIndex < state.unlockedRank) return `Этот ранг уже твой. ${robots}`
  if (rankIndex > state.unlockedRank) {
    if (tier.cards.length === 0) return robots
    if (!tier.tierConfigured) return `Сначала должны открыться предыдущие ранги. ${robots}`
    return `Набери ${tier.threshold} очков, осталось ${Math.max(0, tier.threshold - state.totalPoints)}. ${robots}`
  }
  const next = state.nextStep
  if (next && next.points > state.totalPoints) {
    return `До ступени «${next.label}» осталось очков: ${next.points - state.totalPoints}`
  }
  if (tier.cards.length === 0) return robots
  return `Очков: ${state.totalPoints}. ${robots}`
}
