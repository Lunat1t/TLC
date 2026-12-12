"use client"

import { useEffect, useMemo, useState } from "react"
import { CalendarClock } from "lucide-react"
import { RankIcon } from "@/components/roadmap/rank-icon"
import { SEASON_LABEL_MAX, startSeason } from "@/lib/seasons"
import { rankNames } from "@/lib/student-level"
import type { ClassRpcClient } from "@/lib/presence"
import type { ClassRow } from "./use-class-overview"
import "./season.css"

function defaultLabel(): string {
  const now = new Date()
  const start = now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1
  return `Сезон ${start}/${start + 1}`
}

/**
 * Новый сезон: выбранные ученики уходят в архив с очками и рангом, а очки и ранги начинаются с нуля.
 * Сначала предупреждение, потом подтверждение. Архив остаётся на странице «Класс».
 */
export function SeasonDialog({
  rows,
  client,
  onClose,
  onDone,
}: {
  rows: ClassRow[]
  client: ClassRpcClient
  onClose: () => void
  onDone: (count: number, label: string) => void
}) {
  const [label, setLabel] = useState(defaultLabel)
  const [picked, setPicked] = useState<Set<string>>(() => new Set(rows.map((row) => row.id)))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy) onClose()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [busy, onClose])

  const ready = useMemo(() => label.trim().length > 0 && picked.size > 0, [label, picked])

  function toggle(id: string) {
    setPicked((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function confirm() {
    if (!ready || busy) return
    setBusy(true)
    setError("")
    try {
      const count = await startSeason(client, label, [...picked])
      onDone(count, label.trim())
    } catch {
      setError("Не удалось начать сезон. Ничего не изменилось, повторите позже.")
      setBusy(false)
    }
  }

  return (
    <div className="ss-backdrop" role="dialog" aria-modal="true" aria-label="Новый сезон">
      <div className="ss-box">
        <h2><CalendarClock size={24} aria-hidden="true" /> Начать новый сезон</h2>
        <p>
          Результаты выбранных учеников уйдут в архив (очки, ранг, зачёты и ответы «Знания»), а очки и ранги начнутся с нуля:
          у всех Железо. Архив останется на этой странице, но вернуть очки обратно нельзя.
        </p>

        <label className="ss-field">
          <span>Название сезона</span>
          <input type="text" value={label} maxLength={SEASON_LABEL_MAX} onChange={(event) => setLabel(event.target.value)} />
        </label>

        <div className="ss-head">
          <strong>Ученики: {picked.size} из {rows.length}</strong>
          <span>
            <button type="button" onClick={() => setPicked(new Set(rows.map((row) => row.id)))}>Все</button>
            <button type="button" onClick={() => setPicked(new Set())}>Никого</button>
          </span>
        </div>
        <ul className="ss-list">
          {rows.map((row) => (
            <li key={row.id}>
              <label>
                <input type="checkbox" checked={picked.has(row.id)} onChange={() => toggle(row.id)} />
                <span className="ss-name">{row.name}</span>
                <span className="ss-rank"><RankIcon index={row.rank} size={22} />{rankNames[row.rank]}</span>
                <b>{row.points}</b>
              </label>
            </li>
          ))}
        </ul>

        {error && <p className="ss-error" role="alert">{error}</p>}
        <div className="ss-actions">
          <button type="button" className="ss-danger" disabled={!ready || busy} onClick={() => void confirm()}>
            {busy ? "Начинаем…" : `Начать сезон: ${picked.size}`}
          </button>
          <button type="button" className="ss-secondary" disabled={busy} onClick={onClose}>Отмена</button>
        </div>
      </div>
    </div>
  )
}
