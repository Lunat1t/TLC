"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useAccess } from "@/components/auth/access-provider"
import { activeClassForStudent, joinClass, type ClassRpcClient, type StudentClass } from "@/lib/class-session"
import { createClient } from "@/utils/supabase/client"

const POLL_MS = 8000

/**
 * Идущий урок ученика. Раз в несколько секунд спрашивает базу, пока вкладка открыта.
 * Если уроков нет, функция в базе не выкачена или ученик не из школы, `lesson` равен `null`, интерфейс урока скрыт.
 */
export function useStudentClass() {
  const { role, userId, ready } = useAccess()
  const client = useMemo(() => createClient() as unknown as ClassRpcClient, [])
  const [lesson, setLesson] = useState<StudentClass | null>(null)
  const isStudent = ready && role === "student" && Boolean(userId)

  const refresh = useCallback(async () => {
    if (!isStudent) return
    try {
      setLesson(await activeClassForStudent(client))
    } catch {
      // Ученик без школы или база без миграции: урока для него нет.
      setLesson(null)
    }
  }, [client, isStudent])

  useEffect(() => {
    if (!isStudent) {
      setLesson(null)
      return
    }
    void refresh()
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh()
    }, POLL_MS)
    return () => window.clearInterval(timer)
  }, [isStudent, refresh])

  const join = useCallback(async () => {
    if (!lesson) return
    await joinClass(client, lesson.sessionId)
    await refresh()
  }, [client, lesson, refresh])

  return { client, lesson, join, refresh }
}
