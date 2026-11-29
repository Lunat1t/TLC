"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Check } from "lucide-react"
import { useAccess } from "@/components/auth/access-provider"
import { SkillMark } from "@/components/roadmap/skill-mark"
import { tokenSkills } from "@/lib/map-kits"
import {
  CLASS_SKILLS,
  currentClassId,
  endClass,
  isMissingClassMigration,
  loadBoard,
  pageProgress,
  setSkill,
  startClass,
  tileStatus,
  type ClassBoard,
  type ClassParticipant,
  type ClassRpcClient,
  type ClassSkill,
} from "@/lib/class-session"
import { createClient } from "@/utils/supabase/client"
import "@/components/billing/billing.css"
import "./class.css"

const POLL_MS = 4000
const STATUS_LABEL = { waiting: "ждёт робота", building: "собирает", built: "собрал", offline: "нет связи" } as const
const SKILL_LABEL = Object.fromEntries(tokenSkills.map((skill) => [skill.id, skill.label])) as Record<ClassSkill, string>

interface GroupOption {
  id: string
  name: string
}

/** Экран преподавателя: начать и завершить урок, сетка учеников, окно оценки. */
export function TeacherClass() {
  const { ready } = useAccess()
  const client = useMemo(() => createClient() as unknown as ClassRpcClient, [])
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [board, setBoard] = useState<ClassBoard | null>(null)
  const [groups, setGroups] = useState<GroupOption[]>([])
  const [groupId, setGroupId] = useState("")
  const [loaded, setLoaded] = useState(false)
  const [unavailable, setUnavailable] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())

  const fail = useCallback((cause: unknown, fallback: string) => {
    const e = cause as { code?: string; message?: string }
    if (isMissingClassMigration(e)) setUnavailable("Уроки ещё не включены. Попробуйте позже.")
    else if (e?.code === "42501") setUnavailable("Урок доступен преподавателю школы с активной подпиской.")
    else setError(fallback)
  }, [])

  // Идущий урок и группы школы (если есть) при открытии экрана.
  useEffect(() => {
    if (!ready) return
    let alive = true
    void (async () => {
      try {
        const id = await currentClassId(client)
        if (alive) setSessionId(id)
        const workspace = await client.rpc("tlc_school_workspace")
        const list = (workspace.data as { groups?: Array<{ id: string; name: string }> } | null)?.groups ?? []
        if (alive) setGroups(list.map((g) => ({ id: g.id, name: g.name })))
      } catch (cause) {
        if (alive) fail(cause, "Не удалось загрузить урок.")
      } finally {
        if (alive) setLoaded(true)
      }
    })()
    return () => {
      alive = false
    }
  }, [client, fail, ready])

  const refresh = useCallback(async () => {
    if (!sessionId) return
    try {
      const next = await loadBoard(client, sessionId)
      setBoard(next)
      setNow(Date.now())
      setError("")
    } catch (cause) {
      fail(cause, "Не удалось обновить сетку. Пробуем ещё раз.")
    }
  }, [client, fail, sessionId])

  useEffect(() => {
    if (!sessionId) {
      setBoard(null)
      return
    }
    void refresh()
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh()
    }, POLL_MS)
    return () => window.clearInterval(timer)
  }, [refresh, sessionId])

  async function start() {
    setBusy(true)
    setError("")
    try {
      setSessionId(await startClass(client, groupId || null))
    } catch (cause) {
      fail(cause, "Не удалось начать урок.")
    } finally {
      setBusy(false)
    }
  }

  async function finish() {
    if (!sessionId || !window.confirm("Завершить урок? Ученики выйдут из него, очки сохранятся.")) return
    setBusy(true)
    try {
      await endClass(client, sessionId)
      setSessionId(null)
      setBoard(null)
      setSelectedId(null)
    } catch (cause) {
      fail(cause, "Не удалось завершить урок.")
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
      fail(cause, "Не удалось поставить очки.")
    } finally {
      setBusy(false)
    }
  }

  const selected = board?.participants.find((p) => p.studentId === selectedId) ?? null

  if (unavailable) {
    return (
      <main className="bs-billing-page">
        <section className="bs-card" role="status">
          <h1>Урок</h1>
          <p className="class-hint">{unavailable}</p>
        </section>
      </main>
    )
  }

  return (
    <main className="bs-billing-page">
      <section className="bs-card">
        <h1>Урок</h1>
        {error && <p role="alert" className="class-error">{error}</p>}
        {!loaded ? (
          <p className="class-hint">Загружаем…</p>
        ) : !sessionId ? (
          <div className="class-toolbar">
            {groups.length > 1 && (
              <select className="class-select" aria-label="Группа" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
                <option value="">Вся школа</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
            )}
            <button type="button" className="class-btn" disabled={busy} onClick={() => void start()}>
              Начать урок
            </button>
            <p className="class-hint">Ученики увидят «Войти в урок» на рабочем столе.</p>
          </div>
        ) : (
          <>
            <div className="class-toolbar">
              <button type="button" className="class-btn class-btn-quiet" disabled={busy} onClick={() => void finish()}>
                Завершить урок
              </button>
              <p className="class-hint">Нажмите на ученика, чтобы поставить очки.</p>
            </div>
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
          </>
        )}
      </section>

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
    </main>
  )
}
