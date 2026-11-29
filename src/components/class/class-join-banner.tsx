"use client"

import { useState } from "react"
import Link from "next/link"
import { useStudentClass } from "./use-student-class"
import "./class.css"

/** Плашка на рабочем столе ученика: идёт урок, можно войти. Вне урока ничего не показывает. */
export function ClassJoinBanner() {
  const { lesson, join } = useStudentClass()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  if (!lesson) return null

  async function enter() {
    setBusy(true)
    setError("")
    try {
      await join()
    } catch {
      setError("Не удалось войти в урок. Попробуйте ещё раз.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="class-banner" role="status">
      {lesson.joined ? (
        <>
          <span>Вы в уроке. Откройте инструкцию робота.</span>
          <Link href="/instructions" className="class-btn class-btn-quiet" style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>
            К инструкциям
          </Link>
        </>
      ) : (
        <>
          <span>Идёт урок: {lesson.teacherName}</span>
          <button type="button" className="class-btn class-btn-quiet" disabled={busy} onClick={() => void enter()}>
            {busy ? "Входим…" : "Войти в урок"}
          </button>
        </>
      )}
      {error && <span role="alert">{error}</span>}
    </div>
  )
}
