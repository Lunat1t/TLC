import { rankNames } from "@/lib/student-level"

// Силуэт растёт вместе с рангом: металлы — щиты с метками, камни — огранки,
// «Прайм» — кристалл с короной. Ранг узнаётся по форме, а не только по цвету.
const PLATE = "M32 5 55 18v28L32 59 9 46V18Z"
const SHIELD = "M32 5 55 13v18c0 14-9 23-23 28C18 54 9 45 9 31V13Z"
const STAR = "m32 17 4.4 9.2 10 1.3-7.3 7 1.9 10-9-4.9-9 4.9 1.9-10-7.3-7 10-1.3Z"

type Shape = { body: string; light: string; mark?: string; lines?: string }

const SHAPES: readonly Shape[] = [
  // Железо: пластина с заклёпкой
  { body: PLATE, light: "M32 12 49 22v20L32 52 15 42V22Z", mark: "M32 25a7 7 0 1 1 0 14 7 7 0 0 1 0-14Z" },
  // Бронза: щит с одной полосой
  { body: SHIELD, light: "M32 11 49 17v14c0 11-6 17-17 22-11-5-17-11-17-22V17Z", mark: "m19 28 13 9 13-9v9l-13 9-13-9Z" },
  // Серебро: щит с двумя полосами
  { body: SHIELD, light: "M32 11 49 17v14c0 11-6 17-17 22-11-5-17-11-17-22V17Z", mark: "m20 21 12 8 12-8v7l-12 8-12-8Zm0 14 12 8 12-8v7l-12 8-12-8Z" },
  // Золото: щит со звездой
  { body: SHIELD, light: "M32 11 49 17v14c0 11-6 17-17 22-11-5-17-11-17-22V17Z", mark: STAR },
  // Алмаз: бриллиант
  { body: "M17 9h30l13 17-28 33L4 26Z", light: "m22 15h20l8 11H14Z", lines: "M14 26h36M22 15l-8 11 18 25 18-25-8-11M24 26l8 25 8-25-8-11Z" },
  // Изумруд: восьмигранная огранка
  { body: "M20 5h24l12 12v30L44 59H20L8 47V17Z", light: "M24 15h16l7 7v20l-7 7H24l-7-7V22Z", lines: "M20 5l4 10M44 5l-4 10M56 17l-9 5M56 47l-9-5M44 59l-4-10M20 59l4-10M8 47l9-5M8 17l9 5" },
  // Рубин: вытянутый шестигранник
  { body: "M32 3 54 19v26L32 61 10 45V19Z", light: "M32 16 43 25v14L32 48 21 39V25Z", lines: "M32 3v13M54 19l-11 6M54 45l-11-6M32 61V48M10 45l11-6M10 19l11 6" },
  // Прайм: кристалл с короной
  { body: "m32 2 9 13 17-7-5 22 7 11-28 22L4 41l7-11L6 8l17 7Z", light: "M32 22 46 36 32 53 18 36Z", lines: "M18 36h28M32 22v31", mark: "m22 27-3-10 8 5 5-9 5 9 8-5-3 10Z" },
]

export function RankIcon({ index, size = 40 }: { index: number; size?: number }) {
  const rank = Math.max(0, Math.min(rankNames.length - 1, index))
  const shape = SHAPES[rank]
  const color = (part: string) => `var(--rank-${rank}${part})`
  return (
    <svg
      data-rank-icon={rank}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
    >
      <path d={shape.body} style={{ fill: color(""), stroke: color("-ink") }} strokeWidth={3} strokeLinejoin="round" />
      <path d={shape.light} style={{ fill: color("-light") }} />
      {shape.lines && <path d={shape.lines} fill="none" style={{ stroke: color("-ink") }} strokeWidth={1.6} strokeLinejoin="round" opacity={0.55} />}
      {shape.mark && <path d={shape.mark} style={{ fill: color("-ink") }} />}
    </svg>
  )
}
