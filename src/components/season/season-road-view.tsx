"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { CalendarClock, CalendarDays, Check, FileText, Flag, Globe, MapPin, Trophy } from "lucide-react"
import {
  daysWord,
  formatDay,
  formatStageDates,
  inDays,
  sortedStages,
  type RoadEvent,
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
  const [activeMonth, setActiveMonth] = useState(0)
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
    setActiveMonth(index)
  }, [road, goToMonth])

  // Колесо мыши листает горизонтальную дорогу вбок; вертикальная листается сама.
  useEffect(() => {
    const rib = ribRef.current
    if (!rib || vertical) return
    function onWheel(event: WheelEvent) {
      if (!rib || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
      event.preventDefault()
      rib.scrollLeft += event.deltaY
    }
    rib.addEventListener("wheel", onWheel, { passive: false })
    return () => rib.removeEventListener("wheel", onWheel)
  }, [vertical])

  function onScroll() {
    const rib = ribRef.current
    if (!rib) return
    const middle = vertical ? rib.scrollTop + rib.clientHeight / 3 : rib.scrollLeft + rib.clientWidth / 3
    let current = 0
    monthRefs.current.forEach((month, index) => {
      if (month && (vertical ? month.offsetTop : month.offsetLeft) <= middle) current = index
    })
    setActiveMonth(current)
  }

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
      <div className="sr-rib" ref={ribRef} onScroll={onScroll} onKeyDown={onKeyDown} tabIndex={0} role="region" aria-label={vertical ? "Дорога сезона, листается вниз" : "Дорога сезона, листается вбок"}>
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
      <nav className="sr-nav" aria-label="Месяцы">
        {road.months.map((month, index) => (
          <button
            key={month.key}
            type="button"
            className={`${activeMonth === index ? "is-act" : ""}${month.current ? " is-now" : ""}`}
            aria-label={`${month.title} ${month.year}`}
            onClick={() => goToMonth(index)}
          >
            {month.title.slice(0, 3)}
          </button>
        ))}
      </nav>
    </div>
  )
}

/** Главная плашка: сколько дней до ближайшей станции и какое дело следующее. */
export function SeasonCountdown({ road }: { road: SeasonRoad }) {
  if (road.phase === "after") return <div className="sr-count"><p className="sr-count-main">Сезон завершён. Новый сезон появится на дороге.</p></div>
  if (!road.next) return <div className="sr-count"><p className="sr-count-main">Соревнований на дороге пока нет.</p></div>
  const { event, days } = road.next
  return (
    <div className="sr-count">
      <div className={`sr-count-days ${stationTone(event.stationIndex)}`}>
        <b>{days}</b>
        <span>{daysWord(days)}</span>
      </div>
      <div className="sr-count-tx">
        <p className="sr-count-main">До станции «{event.title}»</p>
        <p>{event.label}, {event.dateText}{event.international ? `, ${event.place}` : ""}</p>
        {road.nextStep && (
          <p className="sr-count-step">
            Следующий шаг: {road.nextStep.event.kind === "apply" ? `заявка на «${road.nextStep.event.title}»` : road.nextStep.event.label}, {inDays(road.nextStep.days)}
          </p>
        )}
      </div>
    </div>
  )
}

/** Простой список дат для учителя и родителей: по месяцам, без подготовки. */
export function SeasonDateList({ road, onOpen }: { road: SeasonRoad; onOpen: (stationId: string) => void }) {
  const rows = road.events.filter((event) => event.kind !== "prep")
  if (rows.length === 0) return <p className="sr-empty">Дат пока нет.</p>
  const groups: { key: string; title: string; rows: RoadEvent[] }[] = []
  for (const event of rows) {
    const key = event.date.slice(0, 7)
    const month = road.months.find((item) => item.key === key)
    const last = groups[groups.length - 1]
    if (last && last.key === key) last.rows.push(event)
    else groups.push({ key, title: month ? `${month.title} ${month.year}` : key, rows: [event] })
  }
  return (
    <div className="sr-list">
      {groups.map((group) => (
        <section key={group.key} className="sr-list-month">
          <h2>{group.title}</h2>
          <ul>
            {group.rows.map((event) => {
              return (
                <li key={event.key} className={event.past ? "is-past" : ""}>
                  <button type="button" onClick={() => onOpen(event.stationId)}>
                    <span className={`sr-list-ic ${stationTone(event.stationIndex)}`}>
                      {event.kind === "apply" ? <FileText size={16} aria-hidden="true" /> : event.kind === "station" ? <Trophy size={16} aria-hidden="true" /> : <Flag size={16} aria-hidden="true" />}
                    </span>
                    <span className="sr-list-date">{event.kind === "apply" ? `до ${event.dateText}` : event.dateText}</span>
                    <span className="sr-list-tx">
                      <b>{event.label}</b>
                      <small>{event.title}{event.place ? ` · ${event.place}` : ""}</small>
                      {event.international && <InternationalBadge />}
                      {event.note && <small>{event.note}</small>}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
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

/** Соревнования без объявленных дат: на дороге их нет, они ждут под ней. */
export function SeasonPending({ road, onOpen }: { road: SeasonRoad; onOpen: (stationId: string) => void }) {
  if (road.pending.length === 0) return null
  return (
    <section className="sr-pending" aria-labelledby="sr-pending-h">
      <h2 id="sr-pending-h"><CalendarClock size={18} aria-hidden="true" /> Даты ожидаются</h2>
      <ul>
        {road.pending.map((station) => (
          <li key={station.id}>
            <button type="button" onClick={() => onOpen(station.id)}>
              <span className={`sr-list-ic ${stationTone(road.stationOrder.indexOf(station.id))}`}><Trophy size={16} aria-hidden="true" /></span>
              <span className="sr-list-tx">
                <b>{station.title}</b>
                <small>{station.pending ?? "Даты ещё не объявлены."}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
