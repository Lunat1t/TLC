"use client"

import { useCallback, useEffect, useRef } from "react"
import { CalendarDays, Check, FileText, Flag, Globe, MapPin, Trophy } from "lucide-react"
import {
  formatDay,
  formatStageDates,
  sortedStages,
  type SeasonRoad,
  type SeasonStation,
} from "@/lib/season-road"
import { useVerticalRoad } from "@/components/ui/use-vertical-road"

/** Ширина одного дня дороги в условных пикселях (умножается на --sr-u): обычный месяц — около 240. */
const DAY_UNITS = 8

/** Каждая станция получает свой цвет по порядку. */
export function stationTone(index: number): string {
  return `sr-tone-${index % 4}`
}

/**
 * Дорога сезона: месяцы слева направо, соревнования — большие станции над линией,
 * заявки — флажки под линией, этапы подготовки — точки на линии. Линия залита до сегодняшнего дня.
 * На телефоне та же дорога идёт сверху вниз: станции справа от линии, заявки слева (season-road.css).
 */
export function SeasonRoadTrack({
  road,
  nickname,
  onOpen,
}: {
  road: SeasonRoad
  nickname: string
  onOpen: (stationId: string) => void
}) {
  const ribRef = useRef<HTMLDivElement>(null)
  const monthRefs = useRef<(HTMLDivElement | null)[]>([])
  const vertical = useVerticalRoad()

  const goToMonth = useCallback((index: number, instant = false) => {
    const rib = ribRef.current
    const month = monthRefs.current[index]
    if (!rib || !month) return
    const behavior = instant ? "auto" : "smooth"
    if (vertical) rib.scrollTo({ top: Math.max(0, month.offsetTop - 20), behavior })
    else rib.scrollTo({ left: Math.max(0, month.offsetLeft - 40), behavior })
  }, [vertical])

  // Дорога открывается на текущем месяце (до начала сезона — на первом, после конца — на последнем).
  useEffect(() => {
    const current = road.months.findIndex((month) => month.current)
    const index = current >= 0 ? current : road.phase === "after" ? road.months.length - 1 : 0
    goToMonth(index, true)
  }, [road, goToMonth])

  // Колесо мыши листает горизонтальную дорогу вбок; вертикальная листается сама.
  useEffect(() => {
    const rib = ribRef.current
    if (!rib || vertical) return
    function onWheel(event: WheelEvent) {
      // Когда список стоит под дорогой, колесо должно листать страницу, а не дорогу.
      if (!rib || !window.matchMedia("(min-width: 1000px)").matches || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
      event.preventDefault()
      rib.scrollLeft += event.deltaY
    }
    rib.addEventListener("wheel", onWheel, { passive: false })
    return () => rib.removeEventListener("wheel", onWheel)
  }, [vertical])

  function onKeyDown(event: React.KeyboardEvent) {
    if (vertical) return
    if (event.key === "ArrowRight") ribRef.current?.scrollBy({ left: 240, behavior: "smooth" })
    if (event.key === "ArrowLeft") ribRef.current?.scrollBy({ left: -240, behavior: "smooth" })
  }

  const totalUnits = Math.round(road.length * DAY_UNITS)
  const big = road.events.filter((event) => event.kind === "station" || event.kind === "stage")
  // Заявки разных лиг стоят близко друг к другу: каждая вторая уходит ниже, чтобы подписи не налезали.
  const applies = road.events.filter((event) => event.kind === "apply")
  return (
    <div className="sr-road-wrap">
      <div className="sr-rib" ref={ribRef} onKeyDown={onKeyDown} tabIndex={0} role="region" aria-label={vertical ? "Дорога сезона, листается вниз" : "Дорога сезона, листается вбок"}>
        <div className="sr-track" style={{ "--sr-len": totalUnits } as React.CSSProperties}>
          <div className="sr-months" aria-hidden="true">
            {road.months.map((month, index) => (
              <div
                key={month.key}
                ref={(el) => { monthRefs.current[index] = el }}
                className={`sr-month${month.current ? " is-now" : ""}${month.past ? " is-past" : ""}`}
                style={{ flexGrow: month.share }}
              >
                <span className="sr-month-name">{month.title}{index === 0 || month.title === "январь" ? ` ${month.year}` : ""}</span>
                <span className="sr-month-short">
                  {month.title.slice(0, 3)}
                  {index === 0 || month.title === "январь" ? <small>{month.year}</small> : null}
                </span>
              </div>
            ))}
          </div>

          <div className="sr-line" />
          <div className="sr-fill" style={{ "--sr-at": road.todayAt } as React.CSSProperties} />

          {road.events.map((event) => {
            const style = { "--sr-at": event.at } as React.CSSProperties
            const tone = stationTone(event.stationIndex)
            if (event.kind === "prep") {
              return (
                <button
                  key={event.key}
                  type="button"
                  className={`sr-dot ${tone}${event.past ? " is-past" : ""}`}
                  style={style}
                  title={`${formatDay(event.date)}: ${event.label}`}
                  aria-label={`Подготовка к «${event.title}», ${formatDay(event.date)}: ${event.label}${event.past ? ", срок прошёл" : ""}`}
                  onClick={() => onOpen(event.stationId)}
                >
                  {event.past && <Check size={12} aria-hidden="true" />}
                </button>
              )
            }
            if (event.kind === "apply") {
              return (
                <button
                  key={event.key}
                  type="button"
                  className={`sr-apply ${tone}${event.past ? " is-past" : ""}${applies.indexOf(event) % 2 ? " is-low" : ""}`}
                  style={style}
                  aria-label={`${event.label} на «${event.title}» до ${formatDay(event.date)}`}
                  onClick={() => onOpen(event.stationId)}
                >
                  <FileText size={14} aria-hidden="true" />
                  <span>Заявка <span className="sr-apply-date">до {formatDay(event.date)}</span></span>
                </button>
              )
            }
            const station = event.kind === "station"
            const lane = big.indexOf(event) % 2
            return (
              <button
                key={event.key}
                type="button"
                className={`sr-stn ${tone}${station ? " is-main" : ""}${event.past ? " is-past" : ""}${lane ? " is-high" : ""}`}
                style={style}
                aria-label={`${event.title}: ${event.label}, ${event.dateText}${event.place ? `, ${event.place}` : ""}${event.international ? ", международный этап" : ""}`}
                onClick={() => onOpen(event.stationId)}
              >
                <span className="sr-stn-ic">{station ? <Trophy size={30} aria-hidden="true" /> : <Flag size={20} aria-hidden="true" />}</span>
                <span className="sr-stn-tx">
                  <b>{event.short}</b>
                  <span>{event.label}</span>
                  <small>
                    {event.international && <Globe size={12} aria-hidden="true" />} {event.dateText}
                  </small>
                </span>
              </button>
            )
          })}

          {road.phase !== "after" && (
            <div className="sr-me" style={{ "--sr-at": road.todayAt } as React.CSSProperties}>
              <div className="sr-av" aria-hidden="true">{nickname.trim().slice(0, 1).toUpperCase() || "Я"}</div>
              <span className="sr-me-tx">{road.phase === "before" ? "старт скоро" : "сегодня"}</span>
              <span className="sr-sr">Вы здесь: {formatDay(road.today)}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/** Карточка станции: этапы, заявка, регламент, подготовка. */
export function StationDetails({ station, today }: { station: SeasonStation; today: string }) {
  return (
    <div className="sr-details">
      <section>
        <h3><CalendarDays size={18} aria-hidden="true" /> Этапы</h3>
        {station.stages.length === 0 && <p className="sr-pending-tx">{station.pending ?? "Даты ещё не объявлены."}</p>}
        <ul className="sr-stages">
          {sortedStages(station).map((stage) => (
            <li key={`${stage.label}-${stage.endsOn}`} className={stage.endsOn < today ? "is-past" : ""}>
              <b>{stage.label}</b>
              <span>{formatStageDates(stage)}</span>
              {stage.place && <small><MapPin size={13} aria-hidden="true" /> {stage.place}</small>}
              {stage.international && <InternationalBadge />}
              {stage.note && <p className="sr-stage-note">{stage.note}</p>}
              {stage.applyBy && (
                <p className={`sr-stage-apply${stage.applyBy < today ? " is-past" : ""}`}>
                  <FileText size={14} aria-hidden="true" /> Заявка до {formatDay(stage.applyBy)}
                </p>
              )}
            </li>
          ))}
        </ul>
        {station.applyBy && (
          <p className={`sr-apply-line${station.applyBy < today ? " is-past" : ""}`}>
            <FileText size={16} aria-hidden="true" /> Заявка до {formatDay(station.applyBy)}
          </p>
        )}
      </section>

      {(station.rules.length > 0 || station.rulesUrl) && (
        <section>
          <h3><FileText size={18} aria-hidden="true" /> Регламент и категории</h3>
          {station.rules.length > 0 && <ul className="sr-rules">{station.rules.map((rule) => <li key={rule}>{rule}</li>)}</ul>}
          {station.rulesUrl && (
            <a className="sr-btn sr-btn-soft" href={station.rulesUrl} target="_blank" rel="noopener noreferrer">Открыть регламент</a>
          )}
        </section>
      )}

      {station.prep.length > 0 && (
        <section>
          <h3><Flag size={18} aria-hidden="true" /> Подготовка</h3>
          <ol className="sr-prep">
            {[...station.prep].sort((a, b) => a.dueOn.localeCompare(b.dueOn)).map((step) => {
              const past = step.dueOn < today
              return (
                <li key={`${step.title}-${step.dueOn}`} className={past ? "is-past" : ""}>
                  <span className="sr-prep-mark" aria-hidden="true">{past ? <Check size={14} /> : null}</span>
                  <span>{step.title}</span>
                  <small>{past ? formatDay(step.dueOn) : `до ${formatDay(step.dueOn)}`}</small>
                </li>
              )
            })}
          </ol>
        </section>
      )}

      <p className="sr-source">Источник: {station.source}</p>
    </div>
  )
}

function InternationalBadge() {
  return <span className="sr-intl"><Globe size={12} aria-hidden="true" /> Международный этап</span>
}
