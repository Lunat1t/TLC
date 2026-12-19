"use client"

import { useEffect, useMemo, useState } from "react"
import { MapPin, Trophy, X } from "lucide-react"
import { useAccess } from "@/components/auth/access-provider"
import { SEASONS, almatyToday, computeAgenda, computeSeasonRoad, pickSeason } from "@/lib/season-road"
import { SeasonAgenda } from "./season-agenda"
import { SeasonRoadTrack, StationDetails, stationTone } from "./season-road-view"
import "./season-road.css"

/** Страница `/season`: только дорога сезона соревнований; станция открывается окном по нажатию. */
export function SeasonRoad() {
  const { profile } = useAccess()
  // Дата считается в браузере, чтобы сервер и клиент не разошлись в «сегодня».
  const [today, setToday] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)

  useEffect(() => setToday(almatyToday()), [])

  const road = useMemo(() => {
    if (!today) return null
    const season = pickSeason(SEASONS, today)
    return season ? computeSeasonRoad(season, today) : null
  }, [today])
  const agenda = useMemo(() => (road ? computeAgenda(road) : []), [road])

  if (!today) return <main className="sr-page"><p className="sr-empty" role="status">Строим дорогу сезона…</p></main>
  if (!road) return <main className="sr-page"><p className="sr-empty">Сезонов пока нет.</p></main>

  const open = road.season.stations.find((station) => station.id === openId) ?? null
  const openIndex = open ? Math.max(0, road.stationOrder.indexOf(open.id)) : 0
  return (
    <main className="sr-page">
      <h1 className="sr-sr">Дорога сезона · {road.season.title.replace(/^Сезон\s*/i, "")}</h1>
      <SeasonRoadTrack road={road} nickname={profile?.nickname || "Я"} onOpen={setOpenId} />
      <SeasonAgenda items={agenda} onOpen={setOpenId} />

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
