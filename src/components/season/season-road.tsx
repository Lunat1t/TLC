"use client"

import { useEffect, useMemo, useState } from "react"
import { MapPin, Trophy, X } from "lucide-react"
import { useAccess } from "@/components/auth/access-provider"
import { SEASONS, almatyToday, computeSeasonRoad, formatDay, pickSeason } from "@/lib/season-road"
import { SeasonCountdown, SeasonDateList, SeasonPending, SeasonRoadTrack, StationDetails, stationTone } from "./season-road-view"
import "./season-road.css"

type View = "road" | "list"

/** Страница `/season`: дорога сезона соревнований в «Пути к прайму» и простой список дат. */
export function SeasonRoad() {
  const { profile } = useAccess()
  // Дата считается в браузере, чтобы сервер и клиент не разошлись в «сегодня».
  const [today, setToday] = useState<string | null>(null)
  const [view, setView] = useState<View>("road")
  const [openId, setOpenId] = useState<string | null>(null)

  useEffect(() => setToday(almatyToday()), [])

  const road = useMemo(() => {
    if (!today) return null
    const season = pickSeason(SEASONS, today)
    return season ? computeSeasonRoad(season, today) : null
  }, [today])

  if (!today) return <main className="sr-page"><p className="sr-empty" role="status">Строим дорогу сезона…</p></main>
  if (!road) return <main className="sr-page"><p className="sr-empty">Сезонов пока нет.</p></main>

  const open = road.season.stations.find((station) => station.id === openId) ?? null
  const openIndex = open ? Math.max(0, road.stationOrder.indexOf(open.id)) : 0
  return (
    <main className="sr-page">
      <header className="sr-head">
        <div>
          <h1>Дорога сезона · {road.season.title.replace(/^Сезон\s*/i, "")}</h1>
          <p>{formatDay(road.season.startsOn)} {road.season.startsOn.slice(0, 4)} – {formatDay(road.season.endsOn)} {road.season.endsOn.slice(0, 4)}</p>
        </div>
        <nav className="sr-views" aria-label="Вид">
          <button type="button" className="sr-view" aria-pressed={view === "road"} onClick={() => setView("road")}>Дорога</button>
          <button type="button" className="sr-view" aria-pressed={view === "list"} onClick={() => setView("list")}>Список дат</button>
        </nav>
      </header>

      <SeasonCountdown road={road} />

      {view === "road" ? (
        <SeasonRoadTrack road={road} nickname={profile?.nickname || "Я"} onOpen={setOpenId} />
      ) : (
        <SeasonDateList road={road} onOpen={setOpenId} />
      )}

      <SeasonPending road={road} onOpen={setOpenId} />

      {open && (
        <StationDialog title={open.title} city={open.city} tone={stationTone(openIndex)} onClose={() => setOpenId(null)}>
          <StationDetails station={open} today={road.today} />
        </StationDialog>
      )}
    </main>
  )
}

function StationDialog({
  title,
  city,
  tone,
  onClose,
  children,
}: {
  title: string
  city: string
  tone: string
  onClose: () => void
  children: React.ReactNode
}) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [onClose])

  return (
    <div className="sr-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div className="sr-dialog" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sr-dialog-head">
          <span className={`sr-dialog-ic ${tone}`}><Trophy size={26} aria-hidden="true" /></span>
          <div>
            <h2>{title}</h2>
            {city && <p><MapPin size={14} aria-hidden="true" /> {city}</p>}
          </div>
          <button type="button" className="sr-close" aria-label="Закрыть" onClick={onClose} autoFocus>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
