"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { usePathname } from "next/navigation"
import { useAccess } from "@/components/auth/access-provider"
import { CLASS_CHANGED_EVENT, currentClassId, type ClassRpcClient } from "@/lib/class-session"
import { createClient } from "@/utils/supabase/client"

const POLL_MS = 15000

/**
 * Есть ли у преподавателя идущий урок. Перепроверяет при смене страницы, сразу после начала или конца урока
 * на этой вкладке и раз в несколько секунд (урок могли начать на другом устройстве).
 */
export function useTeacherClass() {
  const { ready, userId, canManageSchool } = useAccess()
  const path = usePathname()
  const client = useMemo(() => createClient() as unknown as ClassRpcClient, [])
  const [active, setActive] = useState(false)
  const isTeacher = ready && canManageSchool && Boolean(userId)

  const refresh = useCallback(async () => {
    if (!isTeacher) return
    try {
      setActive(Boolean(await currentClassId(client)))
    } catch {
      // Нет сети: оставляем последнее известное состояние.
    }
  }, [client, isTeacher])

  useEffect(() => {
    if (!isTeacher) {
      setActive(false)
      return
    }
    void refresh()
    const onChange = () => void refresh()
    window.addEventListener(CLASS_CHANGED_EVENT, onChange)
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh()
    }, POLL_MS)
    return () => {
      window.removeEventListener(CLASS_CHANGED_EVENT, onChange)
      window.clearInterval(timer)
    }
  }, [isTeacher, path, refresh])

  return active
}
