"use client"

import { FileText, Globe, MapPin } from "lucide-react"
import { daysWord, type AgendaItem } from "@/lib/season-road"
import { stationTone } from "./season-road-view"

/** Список событий сезона по датам: те же этапы, что на дороге. Нажатие открывает станцию. */
export function SeasonAgenda({ items, onOpen }: { items: AgendaItem[]; onOpen: (stationId: string) => void }) {
  return (
    <section className="sr-agenda" aria-labelledby="sr-agenda-title">
      <h2 className="sr-agenda-head" id="sr-agenda-title">События по датам</h2>
      <ol className="sr-agenda-list">
        {items.map((item) => (
          <li key={item.key}>
            <button
              type="button"
              className={`sr-ev ${stationTone(item.stationIndex)}${item.past ? " is-past" : ""}${item.upcoming ? " is-next" : ""}`}
              onClick={() => onOpen(item.stationId)}
            >
              <span className="sr-ev-date">
                {item.dateText}
                {item.upcoming && item.days !== null && (
                  <span className="sr-ev-days">{item.days === 0 ? "сегодня" : item.days === 1 ? "завтра" : `через ${item.days} ${daysWord(item.days)}`}</span>
                )}
                {item.past && <span className="sr-ev-meta">прошло</span>}
              </span>
              <span className="sr-ev-title">{item.title}</span>
              <span className="sr-ev-label">{item.label}</span>
              {(item.place || item.international) && (
                <span className="sr-ev-meta">
                  {item.international ? <Globe size={14} aria-hidden="true" /> : <MapPin size={14} aria-hidden="true" />}
                  {item.international ? "Международный этап" : item.place}
                  {item.international && item.place ? `, ${item.place}` : ""}
                </span>
              )}
              {item.note && <span className="sr-ev-note">{item.note}</span>}
              {item.apply && (
                <span className="sr-ev-apply">
                  <FileText size={14} aria-hidden="true" />
                  Заявка до {item.apply.text}{item.apply.past ? ", срок прошёл" : ""}
                </span>
              )}
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}
