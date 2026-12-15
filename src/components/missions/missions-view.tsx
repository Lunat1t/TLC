"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { Hammer, RotateCw, Send, X } from "lucide-react"
import { useAccess } from "@/components/auth/access-provider"
import { MissionWheel } from "@/components/missions/mission-wheel"
import { MISSION_MAX_POINTS, MISSION_SKILLS, missionErrorText, wheelAngleFor, type MissionRun, type MissionState } from "@/lib/missions"
import { cancelMission, loadMissionPool, loadMissionState, spinMission, submitMission } from "@/lib/missions-client"
import "./missions.css"

const SPIN_MS = 4200
const SPIN_TURNS = 4

function motionReduced(): boolean {
  if (typeof window === "undefined") return false
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.hasAttribute("data-lite")
}

function MarksLine({ run }: { run: MissionRun }) {
  if (!run.marks) return null
  return (
    <p className="ms-marks">
      {MISSION_SKILLS.map((skill) => (
        <span key={skill.id}>{skill.label} {run.marks?.[skill.id]}/{skill.max}</span>
      ))}
    </p>
  )
}

/**
 * Режим «Миссии» на `/play`: колесо фортуны выдаёт миссию, ученик собирает робота и программу на её тему
 * и сдаёт учителю. Миссию выбирает база, колесо только показывает выбор. Пока миссия не оценена, колесо закрыто.
 */
export function MissionsView() {
  const { ready, userId } = useAccess()
  const [state, setState] = useState<MissionState | null>(null)
  const [pool, setPool] = useState<string[]>([])
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [angle, setAngle] = useState(0)
  const [spinMs, setSpinMs] = useState(0)
  const [landed, setLanded] = useState<MissionRun | null>(null)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const angleRef = useRef(0)

  const load = useCallback(async () => {
    setError("")
    try {
      const [next, titles] = await Promise.all([loadMissionState(), loadMissionPool()])
      setState(next)
      setPool(titles)
    } catch (cause) {
      setError(missionErrorText(cause))
    }
  }, [])

  useEffect(() => {
    if (ready && userId) void load()
    return () => window.clearTimeout(timer.current)
  }, [ready, userId, load])

  async function spin() {
    if (busy || pool.length === 0) return
    setBusy(true)
    setError("")
    setConfirmCancel(false)
    try {
      const run = await spinMission()
      const found = pool.indexOf(run.title)
      const index = found >= 0 ? found : Math.floor(Math.random() * pool.length)
      const finish = () => {
        window.clearTimeout(timer.current)
        setLanded(run)
        setState((previous) => ({ current: run, history: previous?.history ?? [] }))
        setBusy(false)
      }
      if (motionReduced()) {
        finish()
        return
      }
      // Полные обороты добавляются к ближайшему целому обороту, чтобы колесо всегда крутилось вперёд.
      const next = Math.ceil(angleRef.current / 360) * 360 + wheelAngleFor(index, pool.length, SPIN_TURNS)
      angleRef.current = next
      setSpinMs(SPIN_MS)
      setAngle(next)
      timer.current = window.setTimeout(finish, SPIN_MS + 150)
    } catch (cause) {
      setError(missionErrorText(cause))
      setBusy(false)
      void load()
    }
  }

  async function act(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError("")
    try {
      await action()
      setLanded(null)
      setConfirmCancel(false)
      await load()
    } catch (cause) {
      setError(missionErrorText(cause))
    } finally {
      setBusy(false)
    }
  }

  if (!ready) return <main className="ms-page"><p className="ms-note" role="status">Загружаем…</p></main>
  if (!userId) {
    return (
      <main className="ms-page">
        <h1>Миссии</h1>
        <p className="ms-note">Войди в аккаунт, чтобы крутить колесо миссий.</p>
        <Link href="/login?next=/play" className="ms-btn ms-btn-main">Войти</Link>
      </main>
    )
  }

  const current = state?.current ?? null
  const wheelOpen = state !== null && !current
  const showWheel = wheelOpen || (busy && !current)

  return (
    <main className="ms-page">
      <h1>Миссии</h1>
      {error && <p className="ms-error" role="alert">{error}</p>}
      {state === null && !error && <p className="ms-note" role="status">Загружаем миссии…</p>}

      <div className="ms-stage">
        {(showWheel || landed) && pool.length > 0 && (
          <div className="ms-wheel-box">
            <MissionWheel titles={pool} angle={angle} spinMs={spinMs} />
            {wheelOpen && (
              <button type="button" className="ms-btn ms-btn-main" onClick={() => void spin()} disabled={busy}>
                <RotateCw size={20} aria-hidden="true" /> {busy ? "Крутится…" : "Крутить колесо"}
              </button>
            )}
          </div>
        )}

        {wheelOpen && pool.length === 0 && <p className="ms-note">Пока нет ни одной миссии. Попроси учителя добавить их.</p>}

        {current && (
          <section className="ms-card" aria-live="polite" aria-label="Твоя миссия">
            <p className="ms-kicker">{current.status === "submitted" ? "Сдано учителю" : landed ? "Тебе выпала миссия" : "Твоя миссия"}</p>
            <h2>{current.title}</h2>
            {current.brief && <p className="ms-brief">{current.brief}</p>}
            {current.status === "active" ? (
              <>
                <p className="ms-brief">Собери робота и программу на эту тему. Когда будет готово, сдай миссию учителю.</p>
                <div className="ms-actions">
                  <Link href="/editor" className="ms-btn"><Hammer size={20} aria-hidden="true" /> Открыть редактор</Link>
                  <button type="button" className="ms-btn ms-btn-main" disabled={busy} onClick={() => void act(submitMission)}>
                    <Send size={20} aria-hidden="true" /> Сдать учителю
                  </button>
                  {confirmCancel ? (
                    <button type="button" className="ms-btn ms-btn-danger" disabled={busy} onClick={() => void act(cancelMission)}>
                      <X size={20} aria-hidden="true" /> Точно отказаться
                    </button>
                  ) : (
                    <button type="button" className="ms-link" onClick={() => setConfirmCancel(true)}>Отказаться от миссии</button>
                  )}
                </div>
              </>
            ) : (
              <p className="ms-brief">Учитель посмотрит работу и поставит оценки. После этого колесо откроется снова.</p>
            )}
          </section>
        )}
      </div>

      {state && state.history.length > 0 && (
        <section className="ms-history" aria-label="Пройденные миссии">
          <h2>Пройденные миссии</h2>
          <ul>
            {state.history.map((run) => (
              <li key={run.id} className="ms-card ms-card-done">
                <strong>{run.title}</strong>
                <span className="ms-points">{run.points} из {MISSION_MAX_POINTS}</span>
                <MarksLine run={run} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}
