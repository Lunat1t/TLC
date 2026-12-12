import { RANK_RIBBON_END, RANK_THRESHOLDS, rankForPoints } from "./rank-scale.ts"

/** Сколько очков до следующего ранга считается «почти там»: такого ученика лента подсвечивает. */
export const NEAR_RANK_POINTS = 10
/** Сколько высот у подписей учеников: чтобы соседние не налезали друг на друга. */
export const CLASS_LANES = 3

export interface ClassRibbonInput {
  id: string
  name: string
  points: number
  /** Полученный ранг: он не ниже ранга по очкам. */
  rank?: number
  online?: boolean
}

export interface ClassRibbonMarker {
  id: string
  name: string
  points: number
  rank: number
  /** Участок ленты (ранг), в котором стоит ученик. */
  segment: number
  /** Доля пути внутри участка, от 0 до 1. */
  fraction: number
  lane: number
  /** До следующего ранга осталось не больше NEAR_RANK_POINTS. */
  near: boolean
  pointsToNext: number | null
  online: boolean
}

/**
 * Раскладывает учеников по ленте: участок, доля пути, высота подписи. Ниже всех по очкам идут первыми,
 * высоты чередуются, так что подписи соседей не лежат на одной линии.
 */
export function layoutClassRibbon(students: readonly ClassRibbonInput[]): ClassRibbonMarker[] {
  const last = RANK_THRESHOLDS.length - 1
  return [...students]
    .map((student) => ({ ...student, points: Math.max(0, Math.trunc(Number(student.points) || 0)) }))
    .sort((a, b) => a.points - b.points || a.name.localeCompare(b.name, "ru") || a.id.localeCompare(b.id))
    .map((student, index) => {
      const byPoints = rankForPoints(student.points)
      const rank = Math.min(last, Math.max(byPoints, Math.trunc(student.rank ?? 0)))
      // Если полученный ранг выше ранга по очкам, ученик стоит у порога своего ранга.
      const shown = Math.max(student.points, RANK_THRESHOLDS[rank])
      const segment = rankForPoints(shown)
      const end = segment < last ? RANK_THRESHOLDS[segment + 1] : RANK_RIBBON_END
      const fraction = Math.min(1, (shown - RANK_THRESHOLDS[segment]) / (end - RANK_THRESHOLDS[segment]))
      const pointsToNext = rank < last ? Math.max(0, RANK_THRESHOLDS[rank + 1] - shown) : null
      return {
        id: student.id,
        name: student.name,
        points: student.points,
        rank,
        segment,
        fraction,
        lane: index % CLASS_LANES,
        near: pointsToNext !== null && pointsToNext <= NEAR_RANK_POINTS,
        pointsToNext,
        online: student.online === true,
      }
    })
}
