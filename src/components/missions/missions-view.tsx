"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { Check, Hammer, Layers, Send } from "lucide-react"
import { useAccess } from "@/components/auth/access-provider"
import {
  MISSION_MAX_POINTS,
  MISSION_NOTE_MAX,
  MISSION_SKILLS,
  hubLabel,
  missionErrorText,
  missionStep,
  validateMissionSubmission,
  type MissionCard,
  type MissionProgram,
  type MissionRun,
  type MissionState,
} from "@/lib/missions"
import { cancelMission, drawMissions, loadMissionPrograms, loadMissionState, pickMission, submitMission } from "@/lib/missions-client"
import "./missions.css"

/** Цвет полоски карты берётся у категорий блоков (`data-block-cat`): новых цветов в теме нет. */
const CARD_COLORS = ["events", "motion", "sensors", "logic", "sound", "variables"] as const
const STEPS = ["Выбери миссию", "Собери", "Сдай", "Оценка"] as const

function colorFor(title: string): (typeof CARD_COLORS)[number] {
  // Цвет зависит от названия, а не от места в раздаче: одна миссия всегда одного цвета.
  let hash = 0
  for (const char of title) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return CARD_COLORS[hash % CARD_COLORS.length]
}

function Steps({ step }: { step: number }) {
  return (
    <ol className="ms-steps" aria-label="Шаги миссии">
      {STEPS.map((label, index) => (
        <li key={label} data-state={index < step ? "done" : index === step ? "now" : "later"} aria-current={index === step ? "step" : undefined}>
          <span className="ms-step-dot" aria-hidden="true">{index < step ? <Check size={14} strokeWidth={3} /> : index + 1}</span>
          {label}
        </li>
      ))}
    </ol>
  )
}

function SentWork({ run }: { run: MissionRun }) {
  if (!run.program && !run.note) return null
  const parts = run.program ? [run.program.name, hubLabel(run.program.hub), run.program.blocks > 0 ? `блоков: ${run.program.blocks}` : ""].filter(Boolean) : []
  return (
    <div className="ms-sent">
      {parts.length > 0 && <p><Layers size={16} aria-hidden="true" /> {parts.join(" · ")}</p>}
      {run.note && <p className="ms-sent-note">«{run.note}»</p>}
    </div>
  )
}

/** Три карты на выбор. Пока карты не вытянуты, видна закрытая колода. */
function Hand({ offer, busy, onDraw, onPick }: { offer: MissionCard[] | null; busy: boolean; onDraw: () => void; onPick: (index: number) => void }) {
  if (!offer) {
    return (
      <section className="ms-card ms-deck" aria-label="Колода миссий">
        <div className="ms-deck-backs" aria-hidden="true">
          <span /><span /><span />
        </div>
        <div className="ms-deck-text">
          <h2>Новая миссия</h2>
          <p className="ms-brief">Вытяни три карты и выбери, какую миссию взять.</p>
          <button type="button" className="ms-btn ms-btn-main" disabled={busy} onClick={onDraw}>
            <Layers size={20} aria-hidden="true" /> {busy ? "Тянем…" : "Вытянуть карты"}
          </button>
        </div>
      </section>
    )
  }
  return (
    <section className="ms-choose" aria-label="Выбери миссию">
      <ul className="ms-hand">
        {offer.map((card, index) => (
          <li key={`${index}-${card.title}`} className="ms-card ms-offer" style={{ animationDelay: `${index * 70}ms` }}>
            <span className="ms-band" data-block-cat={colorFor(card.title)} aria-hidden="true" />
            <h3>{card.title || "Миссия"}</h3>
            {card.brief && <p className="ms-brief">{card.brief}</p>}
            <button type="button" className="ms-btn" disabled={busy} onClick={() => onPick(index)} aria-label={`Взять миссию «${card.title}»`}>
              Беру эту
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function SubmitForm({ busy, onSend, onCancel }: { busy: boolean; onSend: (draft: { projectId: string | null; note: string }) => void; onCancel: () => void }) {
  const [programs, setPrograms] = useState<MissionProgram[] | null>(null)
  const [projectId, setProjectId] = useState<string | null>(null)
  const [note, setNote] = useState("")
  const [problem, setProblem] = useState("")

  useEffect(() => {
    let alive = true
    loadMissionPrograms()
      .then((list) => {
        if (!alive) return
        setPrograms(list)
        setProjectId(list[0]?.id ?? null)
      })
      .catch(() => { if (alive) setPrograms([]) })
    return () => { alive = false }
  }, [])

  function send(event: React.FormEvent) {
    event.preventDefault()
    const error = validateMissionSubmission({ projectId, note })
    setProblem(error ?? "")
    if (!error) onSend({ projectId, note })
  }

  return (
    <form className="ms-submit" onSubmit={send}>
      <fieldset className="ms-programs">
        <legend>Какую программу показать учителю</legend>
        {programs === null && <p className="ms-note" role="status">Загружаем программы…</p>}
        {programs !== null && programs.length === 0 && <p className="ms-note">Программ пока нет. Можно просто написать, что умеет робот.</p>}
        {programs !== null && programs.length > 0 && (
          <div className="ms-program-list">
            {[...programs, null].map((program) => (
              <label key={program?.id ?? "none"} className="ms-program">
                <input type="radio" name="mission-program" checked={projectId === (program?.id ?? null)} onChange={() => setProjectId(program?.id ?? null)} />
                <span>
                  {program ? program.name : "Без программы"}
                  {program && hubLabel(program.hub) && <small>{hubLabel(program.hub)}</small>}
                </span>
              </label>
            ))}
          </div>
        )}
      </fieldset>
      <label className="ms-field">
        Что умеет твой робот
        <textarea value={note} maxLength={MISSION_NOTE_MAX} rows={2} onChange={(event) => setNote(event.target.value)} placeholder="Например: едет по линии и пищит у цели" />
      </label>
      {problem && <p className="ms-error" role="alert">{problem}</p>}
      <div className="ms-actions">
        <button type="submit" className="ms-btn ms-btn-main" disabled={busy || programs === null}>
          <Send size={20} aria-hidden="true" /> Отправить учителю
        </button>
        <button type="button" className="ms-btn" disabled={busy} onClick={onCancel}>Отмена</button>
      </div>
    </form>
  )
}

function Mission({
  run,
  canSwap,
  busy,
  onSubmit,
  onSwap,
}: {
  run: MissionRun
  canSwap: boolean
  busy: boolean
  onSubmit: (draft: { projectId: string | null; note: string }) => void
  onSwap: () => void
}) {
  const [sending, setSending] = useState(false)
  const [confirmSwap, setConfirmSwap] = useState(false)
  const active = run.status === "active"

  return (
    <section className="ms-card ms-mission" aria-label="Твоя миссия">
      <span className="ms-band" data-block-cat={colorFor(run.title)} aria-hidden="true" />
      <div className="ms-mission-main">
        <h2>{run.title}</h2>
        {run.brief && <p className="ms-brief">{run.brief}</p>}
        {active ? (
          sending ? (
            <SubmitForm busy={busy} onSend={onSubmit} onCancel={() => setSending(false)} />
          ) : (
            <div className="ms-actions">
              <Link href="/editor" className="ms-btn"><Hammer size={20} aria-hidden="true" /> Открыть редактор</Link>
              <button type="button" className="ms-btn ms-btn-main" disabled={busy} onClick={() => { setSending(true); setConfirmSwap(false) }}>
                <Send size={20} aria-hidden="true" /> Сдать учителю
              </button>
            </div>
          )
        ) : (
          <>
            <p className="ms-done-note">Сдано. Учитель посмотрит и поставит оценки, потом откроются новые карты.</p>
            <SentWork run={run} />
          </>
        )}
        {active && !sending && canSwap && (
          confirmSwap ? (
            <p className="ms-swap">
              Сменить миссию можно только раз в день.
              <button type="button" className="ms-btn ms-btn-danger" disabled={busy} onClick={onSwap}>Сменить</button>
              <button type="button" className="ms-link" onClick={() => setConfirmSwap(false)}>Оставить</button>
            </p>
          ) : (
            <button type="button" className="ms-link ms-swap-link" onClick={() => setConfirmSwap(true)}>Сменить миссию</button>
          )
        )}
      </div>
      <aside className="ms-score" aria-label="Как оценит учитель">
        <h3>Как оценит учитель</h3>
        <ul>
          {MISSION_SKILLS.map((skill) => (
            <li key={skill.id}>
              <span><strong>{skill.label}</strong><small>{skill.hint}</small></span>
              <span className="ms-max">до {skill.max}</span>
            </li>
          ))}
        </ul>
      </aside>
    </section>
  )
}

/**
 * Режим «Миссии» на `/play`: ученик тянет три карты-миссии и выбирает одну, собирает робота и программу на её тему
 * и сдаёт учителю вместе с программой. Карты выбирает база. Пока миссия не оценена, новые карты не тянутся.
 */
export function MissionsView() {
  const { ready, userId } = useAccess()
  const [state, setState] = useState<MissionState | null>(null)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setError("")
    try {
      setState(await loadMissionState())
    } catch (cause) {
      setError(missionErrorText(cause))
    }
  }, [])

  useEffect(() => {
    if (ready && userId) void load()
  }, [ready, userId, load])

  async function act(action: () => Promise<unknown>) {
    if (busy) return
    setBusy(true)
    setError("")
    try {
      await action()
      await load()
    } catch (cause) {
      // Ошибку показываем после перезагрузки: иначе load() сотрёт её.
      const text = missionErrorText(cause)
      await load()
      setError(text)
    } finally {
      setBusy(false)
    }
  }

  if (!ready) return <main className="ms-page"><p className="ms-note" role="status">Загружаем…</p></main>
  if (!userId) {
    return (
      <main className="ms-page">
        <h1>Миссии</h1>
        <p className="ms-note">Войди в аккаунт, чтобы брать миссии.</p>
        <Link href="/login?next=/play" className="ms-btn ms-btn-main">Войти</Link>
      </main>
    )
  }

  const current = state?.current ?? null

  return (
    <main className="ms-page">
      <header className="ms-head">
        <h1>Миссии</h1>
        <span className="ms-reward">до {MISSION_MAX_POINTS} очков за миссию</span>
      </header>
      {state && <Steps step={missionStep(current)} />}
      {error && <p className="ms-error" role="alert">{error}</p>}
      {state === null && !error && <p className="ms-note" role="status">Загружаем миссии…</p>}

      {state && !current && (
        <Hand
          offer={state.offer}
          busy={busy}
          onDraw={() => void act(drawMissions)}
          onPick={(index) => void act(() => pickMission(index))}
        />
      )}
      {current && (
        <Mission
          key={current.id}
          run={current}
          canSwap={state?.canSwap ?? false}
          busy={busy}
          onSubmit={(draft) => void act(() => submitMission(draft))}
          onSwap={() => void act(cancelMission)}
        />
      )}

      {state && state.history.length > 0 && (
        <section className="ms-history" aria-label="Пройденные миссии">
          <h2 className="ms-title">Пройденные</h2>
          <ul>
            {state.history.map((run) => (
              <li key={run.id} className="ms-card ms-card-done">
                <span className="ms-done-head">
                  <strong>{run.title}</strong>
                  <span className="ms-points">{run.points} из {MISSION_MAX_POINTS}</span>
                </span>
                {run.marks && (
                  <span className="ms-marks">
                    {MISSION_SKILLS.map((skill) => <span key={skill.id}>{skill.label} {run.marks?.[skill.id]}/{skill.max}</span>)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}
