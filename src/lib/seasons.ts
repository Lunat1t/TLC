import type { ClassRpcClient } from "./presence.ts"

/**
 * Сезоны: когда преподаватель начинает новый сезон, результаты учеников уходят в архив,
 * а очки и ранги начинаются с нуля. Здесь разбор архива и вызовы функций базы.
 */
export const SEASON_LABEL_MAX = 60

export interface SeasonEntry {
  id: number
  label: string
  studentId: string
  nickname: string
  closedAt: string
  robotPoints: number
  knowledgePoints: number
  points: number
  rank: number
}

export interface SeasonGroup {
  key: string
  label: string
  closedAt: string
  entries: SeasonEntry[]
}

function count(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0
}

export function parseSeasonArchive(raw: unknown): SeasonEntry[] {
  const out: SeasonEntry[] = []
  for (const item of Array.isArray(raw) ? raw : []) {
    const row = (item && typeof item === "object" ? item : {}) as Record<string, unknown>
    if (typeof row.student_id !== "string" || typeof row.label !== "string" || typeof row.closed_at !== "string") continue
    const robotPoints = count(row.robot_points)
    const knowledgePoints = count(row.knowledge_points)
    out.push({
      id: count(row.id),
      label: row.label,
      studentId: row.student_id,
      nickname: typeof row.nickname === "string" ? row.nickname : "Ученик",
      closedAt: row.closed_at,
      robotPoints,
      knowledgePoints,
      points: robotPoints + knowledgePoints,
      rank: Math.min(7, count(row.rank)),
    })
  }
  return out
}

/** Один сезон закрывается сразу для многих учеников: записи с одним названием и той же минутой идут вместе. */
export function groupSeasons(entries: readonly SeasonEntry[]): SeasonGroup[] {
  const groups = new Map<string, SeasonGroup>()
  for (const entry of entries) {
    const key = `${entry.label}|${entry.closedAt.slice(0, 16)}`
    const group = groups.get(key) ?? { key, label: entry.label, closedAt: entry.closedAt, entries: [] }
    group.entries.push(entry)
    groups.set(key, group)
  }
  return [...groups.values()]
    .map((group) => ({ ...group, entries: [...group.entries].sort((a, b) => b.points - a.points || a.nickname.localeCompare(b.nickname, "ru")) }))
    .sort((a, b) => b.closedAt.localeCompare(a.closedAt))
}

export async function loadSeasonArchive(client: ClassRpcClient): Promise<SeasonEntry[]> {
  try {
    const { data, error } = await client.rpc("tlc_season_archive")
    return error ? [] : parseSeasonArchive(data)
  } catch {
    return []
  }
}

export async function startSeason(client: ClassRpcClient, label: string, studentIds: readonly string[]): Promise<number> {
  const { data, error } = await client.rpc("tlc_season_start", { p_label: label.trim(), p_student_ids: [...studentIds] })
  if (error) throw error
  const students = (data && typeof data === "object" ? (data as Record<string, unknown>).students : 0)
  return count(students)
}
