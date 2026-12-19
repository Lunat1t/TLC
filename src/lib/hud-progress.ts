import { computeRibbon } from "./rank-scale.ts"
import type { RoadmapStatePayload } from "./roadmap-client.ts"

export interface SkillTotals {
  mechanics: number
  logic: number
  creativity: number
}

export interface HudProgress {
  rank: number
  points: number
  /** Очков до следующего ранга; null — выше ранга нет. */
  nextThreshold: number | null
  /** Доля полоски от 0 до 1. */
  fill: number
  /** Очки «Знания» за тесты в начале урока. */
  knowledge: number
  /** Очки навыков за собранных роботов, все наборы вместе. */
  skills: SkillTotals
}

/** Очки навыков ученика: засчитанные части карточек всех наборов. */
export function sumSkillPoints(payload: Pick<RoadmapStatePayload, "cards" | "progress">): SkillTotals {
  const totals: SkillTotals = { mechanics: 0, logic: 0, creativity: 0 }
  for (const card of payload.cards) {
    const done = payload.progress[card.id]
    if (!done) continue
    if (done.mechanicsDone) totals.mechanics += Math.max(0, card.mechanicsPoints)
    if (done.logicDone) totals.logic += Math.max(0, card.logicPoints)
    if (done.creativityDone) totals.creativity += Math.max(0, card.creativityPoints)
  }
  return totals
}

/** Ранг и очки для мини-полоски в углу экрана: очки всех наборов складываются, как на ленте рангов. */
export function pickHudProgress(payload: RoadmapStatePayload | null, knowledgePoints = 0): HudProgress | null {
  if (!payload) return null
  const ribbon = computeRibbon(payload.cards, payload.progress, knowledgePoints)
  return {
    rank: ribbon.rank,
    points: ribbon.markerPoints,
    nextThreshold: ribbon.nextThreshold,
    fill: ribbon.fill,
    knowledge: Math.max(0, Math.trunc(knowledgePoints) || 0),
    skills: sumSkillPoints(payload),
  }
}
