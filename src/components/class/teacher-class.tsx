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
  loadStudents,
  pageProgress,
  setSkill,
  startClassFor,
  tileStatus,
  type ClassBoard,
  type ClassParticipant,
  type ClassRpcClient,
  type ClassSkill,
  type TeachableStudent,
} from "@/lib/class-session"
import { createClient } from "@/utils/supabase/client"
import "@/components/billing/billing.css"
import "./class.css"

const POLL_MS = 4000
const STATUS_LABEL = { invited: "ждёт входа", waiting: "ждёт робота", building: "собирает", built: "собрал", offline: "нет связи" } as const
const SKILL_LABEL = Object.fromEntries(tokenSkills.map((skill) => [skill.id, skill.label])) as Record<ClassSkill, string>

/** Экран преподавателя: начать и завершить урок, сетка учеников, окно оценки. */
export function TeacherClass() {
  const { ready } = useAccess()
  const client = useMemo(() => createClient() as unknown as ClassRpcClient, [])
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [board, setBoard] = useState<ClassBoard | null>(null)
  const [students, setStudents] = useState<TeachableStudent[]>([])
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [query, setQuery] = useState("")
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
        const list = await loadStudents(client)
        if (alive) setStudents(list)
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
      setSessionId(await startClassFor(client, [...picked]))
      setPicked(new Set())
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

  const groupNames = useMemo(() => [...new Set(students.map((s) => s.groupName).filter((name): name is string => Boolean(name)))], [students])
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? students.filter((s) => s.nickname.toLowerCase().includes(q)) : students
  }, [students, query])

  function togglePick(id: string) {
    setPicked((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleGroup(name: string) {
    const ids = students.filter((s) => s.groupName === name).map((s) => s.studentId)
    setPicked((current) => {
      const allIn = ids.every((id) => current.has(id))
      const next = new Set(current)
      for (const id of ids) {
        if (allIn) next.delete(id)
        else next.add(id)
      }
      return next
    })
  }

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
          <>
            {students.length === 0 ? (
              <p className="class-hint">В школе пока нет учеников. Добавьте их кодом школы.</p>
            ) : (
              <>
                <div className="class-toolbar">
                  <input
                    className="class-select"
                    type="search"
                    placeholder="Найти ученика"
                    aria-label="Найти ученика"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  {groupNames.length > 1 && groupNames.map((name) => (
                    <button key={name} type="button" className="class-btn class-btn-quiet" onClick={() => toggleGroup(name)}>
                      {name}
                    </button>
                  ))}
                  <button type="button" className="class-btn class-btn-quiet" onClick={() => setPicked(new Set(visible.map((s) => s.studentId)))}>
                    Выбрать всех
                  </button>
                  <button type="button" className="class-btn class-btn-quiet" disabled={picked.size === 0} onClick={() => setPicked(new Set())}>
                    Снять выбор
                  </button>
                </div>
                <div className="class-grid">
                  {visible.map((s) => (
                    <button
                      key={s.studentId}
                      type="button"
                      className={`class-pick${picked.has(s.studentId) ? " is-picked" : ""}`}
                      aria-pressed={picked.has(s.studentId)}
                      onClick={() => togglePick(s.studentId)}
                    >
                      <span>{s.nickname}</span>
                      {picked.has(s.studentId) && <Check size={18} aria-hidden="true" />}
                    </button>
                  ))}
                </div>
                <div className="class-toolbar" style={{ marginTop: 14 }}>
                  <button type="button" className="class-btn" disabled={busy || picked.size === 0} onClick={() => void start()}>
                    {picked.size === 0 ? "Начать урок" : `Начать урок · ${picked.size}`}
                  </button>
                  <p className="class-hint">У выбранных справа внизу загорится кнопка «Начать урок».</p>
                </div>
              </>
            )}
          </>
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
