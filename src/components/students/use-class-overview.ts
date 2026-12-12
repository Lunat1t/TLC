"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { createClient } from "@/utils/supabase/client"
import { computeRibbon } from "@/lib/rank-scale"
import { mapRpcCard } from "@/lib/roadmap-client"
import type { RoadmapCard } from "@/lib/roadmap"
import { loadOnlineStudents, PRESENCE_POLL_MS, type ClassRpcClient, type OnlineStudent } from "@/lib/presence"
import { loadClassKnowledge, loadStudentRecords, type StudentRecord } from "@/lib/teacher-students"
import { loadSeasonArchive, type SeasonEntry } from "@/lib/seasons"

export interface ClassRow {
  id: string
  name: string
  group: string | null
  points: number
  rank: number
  knowledge: number
  online: boolean
}

/** Краткая сводка для плашки HUD: сколько учеников и сколько в сети. */
export function useClassSummary(enabled: boolean): { total: number; online: number } | null {
  const [summary, setSummary] = useState<{ total: number; online: number } | null>(null)
  useEffect(() => {
    if (!enabled) {
      setSummary(null)
      return
    }
    let alive = true
    const client = createClient() as unknown as ClassRpcClient
    const tick = () =>
      loadOnlineStudents(client).then(
        (list) => alive && setSummary({ total: list.length, online: list.filter((s) => s.online).length }),
        () => {}
      )
    void tick()
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void tick()
    }, PRESENCE_POLL_MS * 3)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [enabled])
  return summary
}

/** Весь класс: очки и ранг каждого ученика по общей шкале, «Знание», кто в сети. Данные те же, что на странице «Ученики». */
export function useClassOverview(enabled: boolean) {
  const client = useMemo(() => createClient() as unknown as ClassRpcClient, [])
  const [students, setStudents] = useState<OnlineStudent[]>([])
  const [cards, setCards] = useState<RoadmapCard[]>([])
  const [records, setRecords] = useState<Record<string, StudentRecord | null>>({})
  const [knowledge, setKnowledge] = useState<Record<string, number>>({})
  const [seasons, setSeasons] = useState<SeasonEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const load = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const [catalog, list] = await Promise.all([client.rpc("tlc_roadmap_admin_catalog"), loadOnlineStudents(client)])
      if (catalog.error) throw catalog.error
      const raw = (catalog.data as { cards?: unknown } | null)?.cards
      setCards(Array.isArray(raw) ? raw.map(mapRpcCard).filter((c): c is RoadmapCard => c !== null) : [])
      setStudents(list)
      setRecords(await loadStudentRecords(client, list.map((s) => s.studentId)))
      setKnowledge(await loadClassKnowledge(client))
      setSeasons(await loadSeasonArchive(client))
    } catch (cause) {
      setError(
        (cause as { code?: string })?.code === "42501"
          ? "Класс виден преподавателю школы с активной подпиской."
          : "Не удалось загрузить класс."
      )
    } finally {
      setLoading(false)
    }
  }, [client])

  useEffect(() => {
    if (enabled) void load()
  }, [enabled, load])

  // Кто в сети обновляется сам, остальное читается один раз.
  useEffect(() => {
    if (!enabled || loading) return
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return
      loadOnlineStudents(client).then(setStudents, () => {})
    }, PRESENCE_POLL_MS)
    return () => window.clearInterval(timer)
  }, [client, enabled, loading])

  const rows = useMemo<ClassRow[]>(
    () =>
      students.flatMap((student) => {
        const record = records[student.studentId]
        if (!record) return []
        const ribbon = computeRibbon(cards, record.progress, knowledge[student.studentId] ?? 0)
        return [{
          id: student.studentId,
          name: student.nickname,
          group: student.groupName,
          points: ribbon.totalPoints,
          rank: ribbon.rank,
          knowledge: knowledge[student.studentId] ?? 0,
          online: student.online,
        }]
      }),
    [cards, knowledge, records, students]
  )

  return { rows, seasons, client, total: students.length, loading, error, reload: load }
}
