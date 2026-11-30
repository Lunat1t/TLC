"use client"

import { useCallback, useEffect, useState } from "react"
import { Check } from "lucide-react"
import { SkillMark } from "@/components/roadmap/skill-mark"
import { tokenSkills } from "@/lib/map-kits"
import {
  CLASS_SKILLS,
  endClass,
  isMissingClassMigration,
  loadBoard,
  pageProgress,
  setSkill,
  tileStatus,
  type ClassBoard,
  type ClassParticipant,
  type ClassRpcClient,
  type ClassSkill,
} from "@/lib/class-session"
import "./class.css"

const POLL_MS = 4000
const STATUS_LABEL = { invited: "ждёт входа", waiting: "ждёт робота", building: "собирает", built: "собрал", offline: "нет связи" } as const
const SKILL_LABEL = Object.fromEntries(tokenSkills.map((skill) => [skill.id, skill.label])) as Record<ClassSkill, string>

/** Идущий урок на странице «Ученики»: сетка учеников, окно очков и кнопка «Завершить урок». */
export function LessonBoard({ client, sessionId, onEnded }: { client: ClassRpcClient; sessionId: string; onEnded: () => void }) {
  const [board, setBoard] = useState<ClassBoard | null>(null)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())

  const refresh = useCallback(async () => {
    try {
      setBoard(await loadBoard(client, sessionId))
      setNow(Date.now())
      setError("")
    } catch {
      setError("Не удалось обновить сетку. Пробуем ещё раз.")
    }
  }, [client, sessionId])

  useEffect(() => {
    void refresh()
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh()
    }, POLL_MS)
    return () => window.clearInterval(timer)
  }, [refresh])

  async function finish() {
    if (!window.confirm("Завершить урок? Ученики выйдут из него, очки сохранятся.")) return
    setBusy(true)
    try {
      await endClass(client, sessionId)
      onEnded()
    } catch {
      setError("Не удалось завершить урок.")
    } finally {
      setBusy(false)
    }
  }

  async function toggle(p: ClassParticipant, skill: ClassSkill) {
    if (!p.cardId) return
    setBusy(true)
    setError("")
    try {
      await setSkill(client, p.studentId, p.cardId, skill, !p.done.includes(skill))
      await refresh()
    } catch (cause) {
      setError(isMissingClassMigration(cause as { code?: string; message?: string }) ? "Уроки ещё не включены." : "Не удалось поставить очки.")
    } finally {
      setBusy(false)
    }
  }

  const selected = board?.participants.find((p) => p.studentId === selectedId) ?? null

  return (
    <section className="class-live" aria-label="Идущий урок">
      <div className="class-toolbar">
        <strong>Урок идёт</strong>
        <button type="button" className="class-btn class-btn-quiet" disabled={busy} onClick={() => void finish()}>
          Завершить урок
        </button>
        <p className="class-hint">Нажмите на ученика, чтобы поставить очки.</p>
      </div>
      {error && <p role="alert" className="class-error">{error}</p>}
      {board && board.participants.length === 0 ? (
        <p className="class-hint">Ждём учеников.</p>
      ) : (
        <div className="class-grid">
          {board?.participants.map((p) => {
            const status = tileStatus(p, now)
            return (
              <button
                key={p.studentId}
                type="button"
                className={`class-tile is-${status}`}
                onClick={() => setSelectedId(p.studentId)}
                aria-label={`${p.nickname}: ${STATUS_LABEL[status]}${p.title ? `, ${p.title}` : ""}`}
              >
                <span className="class-tile-name">{p.nickname}</span>
                <span className="class-tile-robot">{p.title ?? "робот не выбран"}</span>
                <span className="class-tile-status">
                  {STATUS_LABEL[status]}
                  {p.page && p.pages ? ` · ${p.page}/${p.pages}` : ""}
                </span>
                <span className="class-bar" aria-hidden="true">
                  <span style={{ width: `${status === "built" ? 100 : pageProgress(p)}%` }} />
                </span>
              </button>
            )
          })}
        </div>
      )}

      {selected && (
        <div className="class-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setSelectedId(null) }}>
          <section className="class-dialog" role="dialog" aria-modal="true" aria-label={`Очки: ${selected.nickname}`}>
            <h2>{selected.nickname}</h2>
            <p className="class-hint">{selected.title ?? "Робот не выбран"}</p>
            {selected.cardId ? (
              CLASS_SKILLS.filter((skill) => selected.points[skill] > 0).map((skill) => {
                const done = selected.done.includes(skill)
                return (
                  <button
                    key={skill}
                    type="button"
                    className={`class-skill${done ? " is-done" : ""}`}
                    aria-pressed={done}
                    disabled={busy}
                    onClick={() => void toggle(selected, skill)}
                  >
                    <span className="class-skill-label"><SkillMark id={skill} /> {SKILL_LABEL[skill]} +{selected.points[skill]}</span>
                    {done && <Check size={18} aria-hidden="true" />}
                  </button>
                )
              })
            ) : (
              <p className="class-hint">{selected.instructionId ? "Этого робота нет на роадмапе, очков за него нет." : "Ученик ещё не выбрал робота."}</p>
            )}
            <button type="button" className="class-btn class-btn-quiet" onClick={() => setSelectedId(null)}>Закрыть</button>
          </section>
        </div>
      )}
    </section>
  )
}
