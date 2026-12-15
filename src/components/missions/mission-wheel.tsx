"use client"

import type { CSSProperties } from "react"

const SIZE = 200
const CENTER = SIZE / 2
const RADIUS = 94
/** Цвета секторов берутся у категорий блоков (`data-block-cat`): новых цветов в теме нет. */
const CATEGORIES = ["events", "motion", "sensors", "logic", "sound", "variables"] as const
/** Подписи на секторах читаются, пока их не больше этого числа; дальше остаётся только цвет. */
const LABELS_MAX = 14
const LABEL_CHARS = 13

function polar(angle: number, radius: number): [number, number] {
  const rad = ((angle - 90) * Math.PI) / 180
  return [CENTER + radius * Math.cos(rad), CENTER + radius * Math.sin(rad)]
}

function sectorPath(from: number, to: number): string {
  const [x1, y1] = polar(from, RADIUS)
  const [x2, y2] = polar(to, RADIUS)
  const large = to - from > 180 ? 1 : 0
  return `M ${CENTER} ${CENTER} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${RADIUS} ${RADIUS} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`
}

function shortTitle(title: string): string {
  return title.length > LABEL_CHARS ? `${title.slice(0, LABEL_CHARS - 1)}…` : title
}

/**
 * Колесо фортуны. Указатель сверху, колесо поворачивается на `angle` градусов за `spinMs` миллисекунд.
 * Сектор 0 начинается от указателя по часовой стрелке (то же правило у `wheelAngleFor`).
 */
export function MissionWheel({
  titles,
  angle,
  spinMs,
  onSpinEnd,
}: {
  titles: readonly string[]
  angle: number
  spinMs: number
  onSpinEnd?: () => void
}) {
  const count = Math.max(1, titles.length)
  const slice = 360 / count
  const labels = titles.length <= LABELS_MAX
  const style: CSSProperties = {
    transformOrigin: `${CENTER}px ${CENTER}px`,
    transform: `rotate(${angle}deg)`,
    transition: spinMs > 0 ? `transform ${spinMs}ms cubic-bezier(0.12, 0.6, 0.12, 1)` : "none",
  }
  return (
    <svg className="ms-wheel" viewBox={`0 0 ${SIZE} ${SIZE + 14}`} role="img" aria-label="Колесо миссий">
      <g transform="translate(0 14)">
        <g className="ms-spin" style={style} onTransitionEnd={onSpinEnd}>
          {titles.map((title, index) => {
            const from = index * slice
            const middle = from + slice / 2
            const [tx, ty] = polar(middle, RADIUS * 0.58)
            return (
              <g key={`${index}-${title}`} data-block-cat={CATEGORIES[index % CATEGORIES.length]} className="ms-sector">
                <path d={count === 1 ? `M ${CENTER} ${CENTER - RADIUS} A ${RADIUS} ${RADIUS} 0 1 1 ${CENTER - 0.01} ${CENTER - RADIUS} Z` : sectorPath(from, from + slice)} />
                {labels && (
                  <text x={tx} y={ty} transform={`rotate(${middle - 90} ${tx} ${ty})`} textAnchor="middle" dominantBaseline="middle">
                    {shortTitle(title)}
                  </text>
                )}
              </g>
            )
          })}
        </g>
        <circle className="ms-hub" cx={CENTER} cy={CENTER} r="13" />
      </g>
      <path className="ms-pointer" d={`M ${CENTER - 11} 0 L ${CENTER + 11} 0 L ${CENTER} 22 Z`} />
    </svg>
  )
}
