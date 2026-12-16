"use client"

import { Fragment, useMemo } from "react"
import { RankIcon } from "@/components/roadmap/rank-icon"
import { CLASS_LANES, NEAR_RANK_POINTS, layoutClassRibbon, type ClassRibbonInput } from "@/lib/class-ribbon"
import { RANK_RIBBON_END, RANK_THRESHOLDS } from "@/lib/rank-scale"
import { rankNames } from "@/lib/student-level"
import "./class-ribbon.css"

const AVATAR_COLORS = ["#ff8a3d", "#c084fc", "#38bdf8", "#34d399", "#f472b6", "#fbbf24", "#60a5fa", "#f87171", "#a3e635"]

function colorFor(name: string): string {
  let hash = 0
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return AVATAR_COLORS[hash % AVATAR_COLORS.length]
}

/**
 * Лента класса: все ученики на одной линии рангов. Сразу видно, кто впереди, а кто стоит у порога:
 * янтарная рамка у тех, кому до следующего ранга осталось немного очков.
 * На телефоне линия идёт сверху вниз: ранги слева, ученики справа в CLASS_LANES столбцах (class-ribbon.css).
 */
export function ClassRibbon({ students }: { students: ClassRibbonInput[] }) {
  const markers = useMemo(() => layoutClassRibbon(students), [students])
  const near = markers.filter((marker) => marker.near).length
  if (markers.length === 0) return null
  return (
    <section className="cr" aria-label="Лента класса">
      <header className="cr-head">
        <h2>Лента класса</h2>
        <p>
          {near > 0 ? `Рядом со следующим рангом: ${near}. ` : ""}
          Янтарная рамка: до ранга осталось {NEAR_RANK_POINTS} очков или меньше. Зелёная точка: ученик в сети.
        </p>
      </header>
      <div className="cr-scroll">
        <div className="cr-track">
          {rankNames.map((name, index) => {
            const last = index === rankNames.length - 1
            const end = last ? RANK_RIBBON_END : RANK_THRESHOLDS[index + 1]
            return (
              <div key={name} className={`cr-seg${last ? " cr-last" : ""}${index === 0 ? " cr-first" : ""}`}>
                <div className="cr-line" />
                <span className="cr-th" aria-hidden="true">{RANK_THRESHOLDS[index]}</span>
                <div className="cr-stn" title={`${name}: от ${RANK_THRESHOLDS[index]} до ${end} очков`}>
                  <RankIcon index={index} size={34} />
                  <b>{name}</b>
                </div>
                {markers.filter((marker) => marker.segment === index).map((marker) => (
                  <Fragment key={marker.id}>
                    <div
                      className={`cr-stu${marker.near ? " is-near" : ""}${marker.online ? " is-online" : ""}`}
                      style={{ "--cr-at": marker.fraction, "--cr-lane": marker.lane, "--cr-lanes": CLASS_LANES, "--cr-color": colorFor(marker.name) } as React.CSSProperties}
                      title={`${marker.name}: ${marker.points} очков, ${rankNames[marker.rank]}${marker.pointsToNext !== null ? `, до следующего ранга ${marker.pointsToNext}` : ""}`}
                    >
                      <span className="cr-av" aria-hidden="true">{marker.name.trim().slice(0, 1).toUpperCase()}</span>
                      <span className="cr-name">{marker.name.split(" ")[0]}</span>
                      <i className="cr-stem" aria-hidden="true" />
                    </div>
                  </Fragment>
                ))}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
