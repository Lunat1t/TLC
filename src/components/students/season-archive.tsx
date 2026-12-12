"use client"

import { RankIcon } from "@/components/roadmap/rank-icon"
import { groupSeasons, type SeasonEntry } from "@/lib/seasons"
import { rankNames } from "@/lib/student-level"
import { useMemo } from "react"
import "./season.css"

/** Прошлые сезоны класса: название, дата и результаты учеников на момент закрытия. */
export function SeasonArchive({ entries }: { entries: SeasonEntry[] }) {
  const groups = useMemo(() => groupSeasons(entries), [entries])
  if (groups.length === 0) return null
  return (
    <section className="sa" aria-label="Прошлые сезоны">
      <h2>Прошлые сезоны</h2>
      {groups.map((group) => (
        <details key={group.key} className="sa-group">
          <summary>
            <strong>{group.label}</strong>
            <span>{new Date(group.closedAt).toLocaleDateString("ru-RU")} · учеников {group.entries.length}</span>
          </summary>
          <ol>
            {group.entries.map((entry, index) => (
              <li key={entry.id}>
                <span className="sa-place">{index + 1}</span>
                <span className="sa-name">{entry.nickname}</span>
                <span className="sa-rank"><RankIcon index={entry.rank} size={22} />{rankNames[entry.rank]}</span>
                <b>{entry.points}</b>
              </li>
            ))}
          </ol>
        </details>
      ))}
    </section>
  )
}
