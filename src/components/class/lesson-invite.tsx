"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Users } from "lucide-react"
import { useStudentClass } from "./use-student-class"
import "./class.css"

/** Сообщение ученику: учитель начал урок. Пока ученик не вошёл, висит над страницей; «Присоединиться» ведёт к инструкциям. */
export function LessonInvite() {
  const router = useRouter()
  const { lesson, join } = useStudentClass()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  if (!lesson || lesson.joined) return null

  async function accept() {
    if (busy) return
    setBusy(true)
    setFailed(false)
    try {
      await join()
      router.push("/instructions")
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="class-invite" role="status" aria-live="polite">
      <Users size={22} aria-hidden="true" />
      <div className="class-invite-text">
        <strong>Урок начался</strong>
        <span>{failed ? "Не получилось войти. Попробуйте ещё раз." : lesson.teacherName}</span>
      </div>
      <button type="button" className="class-btn" disabled={busy} onClick={() => void accept()}>
        Присоединиться
      </button>
    </div>
  )
}
