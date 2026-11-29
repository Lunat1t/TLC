"use client"

import { useState, type ReactNode } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Users } from "lucide-react"
import { useAccess } from "@/components/auth/access-provider"
import { useStudentClass } from "./use-student-class"
import { useTeacherClass } from "./use-teacher-class"
import "./class.css"

/** Язычок рамки справа внизу на всех страницах приложения: там живёт кнопка урока. */
function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="studio-create-dock class-dock" role="toolbar" aria-label="Урок">
      <svg className="studio-create-shoulder is-left" viewBox="0 0 18 18" fill="none" aria-hidden="true">
        <path d="M18 0A18 18 0 0 1 0 18H18V0Z" fill="currentColor" />
      </svg>
      {children}
      <svg className="studio-create-shoulder is-right" viewBox="0 0 18 18" fill="none" aria-hidden="true">
        <path d="M0 0A18 18 0 0 0 18 18H0V0Z" fill="currentColor" />
      </svg>
    </div>
  )
}

/** Ученик: серая «Начать урок», пока учитель не позвал; загорается, когда позвал; по нажатию входит и идёт к инструкциям. */
function StudentButton() {
  const router = useRouter()
  const { lesson, join } = useStudentClass()
  const [busy, setBusy] = useState(false)
  const state = !lesson ? "idle" : lesson.joined ? "joined" : "lit"

  async function press() {
    if (state === "idle" || busy) return
    if (state === "lit") {
      setBusy(true)
      try {
        await join()
      } catch {
        setBusy(false)
        return
      }
      setBusy(false)
    }
    router.push("/instructions")
  }

  const label = state === "joined" ? "В уроке" : "Начать урок"
  const hint = state === "idle" ? "Учитель ещё не начал урок" : state === "lit" ? `Войти в урок: ${lesson?.teacherName ?? ""}` : "Выбрать робота в инструкциях"
  return (
    <button
      type="button"
      className={`class-dock-btn is-${state}`}
      aria-disabled={state === "idle"}
      aria-label={`${label}. ${hint}`}
      title={hint}
      onClick={() => void press()}
    >
      <Users size={20} aria-hidden="true" />
      <span className="class-dock-label">{label}</span>
    </button>
  )
}

/** Преподаватель: «Создать урок», а пока урок идёт — зелёная «К уроку». */
function TeacherButton() {
  const active = useTeacherClass()
  const label = active ? "К уроку" : "Создать урок"
  return (
    <Link href="/teacher/lesson" className={`class-dock-btn is-${active ? "joined" : "teacher"}`} aria-label={label} title={label}>
      <Users size={20} aria-hidden="true" />
      <span className="class-dock-label">{label}</span>
    </Link>
  )
}

export function ClassDock() {
  const { role, canManageSchool, ready } = useAccess()
  if (!ready) return null
  if (canManageSchool) {
    return (
      <Frame>
        <TeacherButton />
      </Frame>
    )
  }
  if (role === "student") {
    return (
      <Frame>
        <StudentButton />
      </Frame>
    )
  }
  return null
}
