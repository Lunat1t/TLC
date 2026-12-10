"use client"

import { useEffect, useMemo } from "react"
import { useAccess } from "@/components/auth/access-provider"
import { PRESENCE_PING_MS, pingPresence, type ClassRpcClient } from "@/lib/presence"
import { createClient } from "@/utils/supabase/client"

/**
 * Пульс ученика: пока вкладка открыта и ученик вошёл в аккаунт, раз в полминуты база узнаёт, что он онлайн.
 * Ничего не показывает. Ученик не из школы или база без миграции просто не отмечаются.
 */
export function PresenceHeartbeat() {
  const { role, userId, ready } = useAccess()
  const client = useMemo(() => createClient() as unknown as ClassRpcClient, [])
  const active = ready && role === "student" && Boolean(userId)

  useEffect(() => {
    if (!active) return
    const ping = () => {
      if (document.visibilityState === "visible") void Promise.resolve(pingPresence(client)).catch(() => {})
    }
    ping()
    const timer = window.setInterval(ping, PRESENCE_PING_MS)
    document.addEventListener("visibilitychange", ping)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", ping)
    }
  }, [active, client])

  return null
}
