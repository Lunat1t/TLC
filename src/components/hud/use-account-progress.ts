"use client"

import { useEffect, useRef, useState } from "react"
import { usePathname } from "next/navigation"
import { useAccess } from "@/components/auth/access-provider"
import { pickHudProgress, type HudProgress } from "@/lib/hud-progress"
import { parseRoadmapStatePayload } from "@/lib/roadmap-client"
import { loadKnowledgePoints } from "@/lib/knowledge-client"
import { createClient } from "@/utils/supabase/client"

const REFRESH_MS = 30_000

/**
 * Ранг и очки ученика для угла экрана. Роадмап читается один раз и обновляется при смене
 * страницы не чаще раза в полминуты. Нет подписки, роадмапа или ошибка — виджет не показывается.
 */
export function useAccountProgress(): HudProgress | null {
  const { userId, role, canAccessLearning, ready } = useAccess()
  const path = usePathname()
  const [progress, setProgress] = useState<HudProgress | null>(null)
  const loadedAt = useRef(0)
  const alive = useRef(true)
  const enabled = ready && Boolean(userId) && canAccessLearning && role === "student"

  useEffect(() => {
    if (!enabled) {
      setProgress(null)
      loadedAt.current = 0
      return
    }
    if (Date.now() - loadedAt.current < REFRESH_MS) return
    loadedAt.current = Date.now()
    void (async () => {
      try {
        const { data, error } = await createClient().rpc("tlc_roadmap_state")
        if (!alive.current || error) return
        const knowledge = await loadKnowledgePoints()
        if (!alive.current) return
        setProgress(pickHudProgress(parseRoadmapStatePayload(data), knowledge))
      } catch {
        /* виджет просто не показываем */
      }
    })()
  }, [enabled, path])

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  return progress
}
