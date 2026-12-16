"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Check, Eye, EyeOff, Layers, Pencil, Plus, Target, Trash2 } from "lucide-react"
import { useAccess } from "@/components/auth/access-provider"
import { SubscriptionGate } from "@/components/billing/subscription-gate"
import {
  MISSION_BRIEF_MAX,
  MISSION_SKILLS,
  MISSION_TITLE_MAX,
  hubLabel,
  markTotal,
  missionErrorText,
  submittedCount,
  validateMissionDraft,
  type MissionMarks,
  type MissionSkillId,
  type TeacherMission,
  type TeacherMissionRun,
} from "@/lib/missions"
import {
  deleteTeacherMission,
  gradeMission,
  loadTeacherMissionRuns,
  loadTeacherMissions,
  saveTeacherMission,
} from "@/lib/missions-client"
import "@/components/roadmap/roadmap.css"
import "@/components/quizzes/teacher-quizzes.css"
import "./teacher-missions.css"

type Editing = { kind: "new" } | { kind: "edit"; id: string } | null

/**
 * Страница «Миссии» (`/teacher/missions`): преподаватель оценивает сданные миссии и ведёт список миссий для карт.
 * Готовые миссии копируются ему при первом открытии: их можно править, скрывать, удалять и добавлять свои.
 */
export function TeacherMissions() {
  const router = useRouter()
  const { ready, userId, role, isAdmin, canManageSchool, error: accessError, refreshProfile } = useAccess()
  const allowed = Boolean(userId && (role === "teacher" || isAdmin))
  const entitled = allowed && (canManageSchool || isAdmin)

  const [missions, setMissions] = useState<TeacherMission[]>([])
  const [runs, setRuns] = useState<TeacherMissionRun[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [editing, setEditing] = useState<Editing>(null)

  const reload = useCallback(async () => {
    setError("")
    try {
      const [list, given] = await Promise.all([loadTeacherMissions(), loadTeacherMissionRuns()])
      setMissions(list)
      setRuns(given)
    } catch (caught) {
      setError(missionErrorText(caught))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (ready && entitled) void reload()
  }, [entitled, ready, reload])

  useEffect(() => {
    if (!ready || allowed || accessError) return
    router.replace(userId ? "/dashboard" : "/login?next=/teacher/missions")
  }, [accessError, allowed, ready, router, userId])

  if (!ready || (!allowed && !accessError)) {
    return <main className="rm-page"><div className="rm-shell"><div className="rm-empty" role="status">Проверяем доступ…</div></div></main>
  }
  if (accessError) {
    return (
      <main className="rm-page">
        <div className="rm-shell">
          <div className="rm-empty" role="alert">
            <p>Не удалось проверить доступ.</p>
            <button type="button" className="rm-btn-primary" onClick={() => void refreshProfile()}>Повторить</button>
          </div>
        </div>
      </main>
    )
  }
  if (!entitled) {
    return (
      <main className="rm-page">
        <SubscriptionGate title="Миссии" description="Миссии для учеников доступны по подписке Plus или Pro." userId={userId} nextPath="/teacher/missions" />
      </main>
    )
  }

  const waiting = submittedCount(runs)

  return (
    <main className="rm-page">
      <div className="rm-shell tq-shell">
        <div className="tq-head">
          <h1><Target size={28} aria-hidden="true" /> Миссии</h1>
          <button type="button" className="tq-btn tq-btn-main" onClick={() => setEditing({ kind: "new" })}>
            <Plus size={18} aria-hidden="true" /> Новая миссия
          </button>
        </div>
        <p className="tq-lead">
          Ученик в режиме «Миссии» тянет три карты из открытых миссий и выбирает одну. Он собирает робота и программу на эту тему
          и сдаёт вам вместе с программой. Вы ставите оценки: механика до 5, логика до 5, творчество до 10. Сумма идёт в очки ранга.
        </p>
        {error && (
          <div className="rm-banner is-error" role="alert">
            {error} <button type="button" className="rm-btn-secondary" onClick={() => void reload()}>Повторить</button>
          </div>
        )}

        {editing?.kind === "new" && (
          <MissionEditor
            key="new"
            onCancel={() => setEditing(null)}
            onSave={async (draft) => { await saveTeacherMission({ id: null, ...draft, isOpen: true }); setEditing(null); await reload() }}
          />
        )}

        {loading ? (
          <div className="rm-empty" role="status">Загружаем миссии…</div>
        ) : (
          <>
            <section className="tm-section" aria-label="Работы учеников">
              <h2>Работы учеников{waiting > 0 ? ` (ждут оценки: ${waiting})` : ""}</h2>
              {runs.length === 0 ? (
                <p className="tq-lead">Пока ни у кого нет миссий.</p>
              ) : (
                <ul className="tq-list">
                  {runs.map((run) => (
                    <li key={run.id}><RunRow run={run} onChanged={reload} /></li>
                  ))}
                </ul>
              )}
            </section>

            <section className="tm-section" aria-label="Миссии для карт">
              <h2>Миссии для карт</h2>
              {missions.length === 0 ? (
                <p className="tq-lead">Миссий нет. Добавьте первую: без неё ученик увидит готовые варианты.</p>
              ) : (
                <ul className="tq-list">
                  {missions.map((mission) =>
                    editing?.kind === "edit" && editing.id === mission.id ? (
                      <li key={mission.id}>
                        <MissionEditor
                          mission={mission}
                          onCancel={() => setEditing(null)}
                          onSave={async (draft) => { await saveTeacherMission({ id: mission.id, ...draft, isOpen: mission.isOpen }); setEditing(null); await reload() }}
                        />
                      </li>
                    ) : (
                      <li key={mission.id}><MissionRow mission={mission} onEdit={() => setEditing({ kind: "edit", id: mission.id })} onChanged={reload} /></li>
                    )
                  )}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  )
}

function MissionRow({ mission, onEdit, onChanged }: { mission: TeacherMission; onEdit: () => void; onChanged: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState("")

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError("")
    try {
      await action()
      await onChanged()
    } catch (caught) {
      setError(missionErrorText(caught))
      setBusy(false)
    }
  }

  return (
    <div className="tq-card tm-row">
      <span className="tq-card-title">
        <strong>{mission.title}</strong>
        <span className="tq-chip" data-open={mission.isOpen}>{mission.isOpen ? "В колоде" : "Скрыта"}</span>
      </span>
      {mission.brief && <span className="tm-brief">{mission.brief}</span>}
      {error && <span className="tq-error" role="alert">{error}</span>}
      <span className="tq-row-actions">
        <button type="button" className="tq-icon-btn" aria-label={`Править миссию «${mission.title}»`} onClick={onEdit}><Pencil size={18} aria-hidden="true" /></button>
        <button
          type="button"
          className="tq-icon-btn"
          disabled={busy}
          aria-label={mission.isOpen ? `Убрать «${mission.title}» из колоды` : `Вернуть «${mission.title}» в колоду`}
          onClick={() => void run(() => saveTeacherMission({ id: mission.id, title: mission.title, brief: mission.brief, isOpen: !mission.isOpen }))}
        >
          {mission.isOpen ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
        {confirm ? (
          <button type="button" className="tq-btn tq-btn-danger" disabled={busy} onClick={() => void run(() => deleteTeacherMission(mission.id))}>Удалить миссию</button>
        ) : (
          <button type="button" className="tq-icon-btn" aria-label={`Удалить миссию «${mission.title}»`} onClick={() => setConfirm(true)}><Trash2 size={18} aria-hidden="true" /></button>
        )}
      </span>
    </div>
  )
}

function MissionEditor({
  mission,
  onSave,
  onCancel,
}: {
  mission?: TeacherMission
  onSave: (draft: { title: string; brief: string }) => Promise<void>
  onCancel: () => void
}) {
  const [title, setTitle] = useState(mission?.title ?? "")
  const [brief, setBrief] = useState(mission?.brief ?? "")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const problem = validateMissionDraft({ title, brief })
    if (problem) {
      setError(problem)
      return
    }
    setBusy(true)
    setError("")
    try {
      await onSave({ title: title.trim(), brief: brief.trim() })
    } catch (caught) {
      setError(missionErrorText(caught))
      setBusy(false)
    }
  }

  return (
    <form className="tq-editor" onSubmit={submit}>
      <label className="tq-field">
        Название миссии
        <input value={title} maxLength={MISSION_TITLE_MAX} onChange={(e) => setTitle(e.target.value)} placeholder="Например, Робот-спасатель" autoFocus />
      </label>
      <label className="tq-field">
        Что нужно сделать
        <textarea value={brief} maxLength={MISSION_BRIEF_MAX} rows={3} onChange={(e) => setBrief(e.target.value)} placeholder="Коротко: что должен уметь робот" />
      </label>
      {error && <p className="tq-error" role="alert">{error}</p>}
      <div className="tq-actions">
        <button type="submit" className="tq-btn tq-btn-main" disabled={busy}><Check size={18} aria-hidden="true" /> Сохранить</button>
        <button type="button" className="tq-btn" onClick={onCancel}>Отмена</button>
      </div>
    </form>
  )
}

const STATUS_TEXT = { active: "Делает", submitted: "Сдал, ждёт оценки", graded: "Оценено" } as const

type Draft = Record<MissionSkillId, number | null>

function SentWork({ run }: { run: TeacherMissionRun }) {
  if (!run.program && !run.note) return <span className="tm-sent tm-sent-empty">Ученик ничего не приложил.</span>
  const parts = run.program ? [run.program.name, hubLabel(run.program.hub), run.program.blocks > 0 ? `блоков: ${run.program.blocks}` : ""].filter(Boolean) : []
  return (
    <span className="tm-sent">
      {parts.length > 0 && <span className="tm-sent-program"><Layers size={16} aria-hidden="true" /> Программа: {parts.join(" · ")}</span>}
      {run.note && <span>«{run.note}»</span>}
    </span>
  )
}

function RunRow({ run, onChanged }: { run: TeacherMissionRun; onChanged: () => Promise<void> }) {
  // Оценки не выбраны заранее: случайное нажатие «Поставить» не должно ставить нули.
  const [draft, setDraft] = useState<Draft>({ mechanics: null, logic: null, creativity: null })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const complete = MISSION_SKILLS.every((skill) => draft[skill.id] !== null)
  const marks: MissionMarks = { mechanics: draft.mechanics ?? 0, logic: draft.logic ?? 0, creativity: draft.creativity ?? 0 }

  async function grade() {
    if (!complete) return
    setBusy(true)
    setError("")
    try {
      await gradeMission(run.id, marks)
      await onChanged()
    } catch (caught) {
      setError(missionErrorText(caught))
      setBusy(false)
    }
  }

  return (
    <div className="tq-card tm-row" data-status={run.status}>
      <span className="tq-card-title">
        <strong>{run.nickname}: {run.title}</strong>
        <span className="tq-chip" data-open={run.status === "graded"}>{STATUS_TEXT[run.status]}</span>
      </span>
      {run.status !== "active" && <SentWork run={run} />}
      {run.status === "graded" && run.marks && (
        <span className="tq-card-meta">
          {MISSION_SKILLS.map((skill) => <span key={skill.id}>{skill.label} {run.marks?.[skill.id]}/{skill.max}</span>)}
          <span>Очки: {run.points}</span>
        </span>
      )}
      {run.status === "submitted" && (
        <div className="tm-grade">
          {MISSION_SKILLS.map((skill) => (
            <fieldset key={skill.id} className="tm-skill">
              <legend>{skill.label} <small>{skill.hint}</small></legend>
              <span className="tm-scale">
                {Array.from({ length: skill.max + 1 }, (_, value) => (
                  <button
                    key={value}
                    type="button"
                    className="tm-mark"
                    aria-pressed={draft[skill.id] === value}
                    aria-label={`${skill.label}: ${value}`}
                    onClick={() => setDraft((previous) => ({ ...previous, [skill.id]: value }))}
                  >
                    {value}
                  </button>
                ))}
              </span>
            </fieldset>
          ))}
          {error && <p className="tq-error" role="alert">{error}</p>}
          <button type="button" className="tq-btn tq-btn-main" disabled={busy || !complete} onClick={() => void grade()}>
            <Check size={18} aria-hidden="true" /> {complete ? `Поставить оценки (${markTotal(marks)})` : "Выберите три оценки"}
          </button>
        </div>
      )}
    </div>
  )
}
