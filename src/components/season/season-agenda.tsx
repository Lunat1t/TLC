"use client"

import { FileText, Flag, Globe, Trophy } from "lucide-react"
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
              <span className="sr-ev-ic">{item.main ? <Trophy size={20} aria-hidden="true" /> : <Flag size={18} aria-hidden="true" />}</span>
              <span className="sr-ev-body">
                <span className="sr-ev-date">
                  {item.dateText}
                  {item.upcoming && item.days !== null && (
                    <span className="sr-ev-days">{item.days === 0 ? "сегодня" : item.days === 1 ? "завтра" : `через ${item.days} ${daysWord(item.days)}`}</span>
                  )}
                  {item.apply && (
                    <span className={`sr-ev-apply${item.apply.past ? " is-past" : ""}`} title={`Заявка до ${item.apply.text}${item.apply.past ? ", срок прошёл" : ""}`}>
                      <FileText size={13} aria-hidden="true" /> до {item.apply.text}
                    </span>
                  )}
                </span>
                <span className="sr-ev-title"><b>{item.short}</b> · {item.label}</span>
                {(item.place || item.international) && (
                  <span className="sr-ev-meta">
                    {item.international && <Globe size={13} aria-hidden="true" />}
                    {item.international ? `Международный этап${item.place ? `, ${item.place}` : ""}` : item.place}
                  </span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}
