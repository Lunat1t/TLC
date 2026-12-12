import { rankNames } from "@/lib/student-level"

// Значок ранга — многоугольник: у «Железа» три стороны, с каждым рангом на одну больше, у «Прайма» десять.
// Ранг узнаётся по числу углов и по цвету (--rank-N в theme.css).
const CENTER = 32
const OUTER = 28
const INNER = 15

function polygon(sides: number, radius: number): string {
  return Array.from({ length: sides }, (_, k) => {
    const angle = ((-90 + (k * 360) / sides) * Math.PI) / 180
    return `${(CENTER + radius * Math.cos(angle)).toFixed(1)},${(CENTER + radius * Math.sin(angle)).toFixed(1)}`
  }).join(" ")
}

export function RankIcon({ index, size = 40 }: { index: number; size?: number }) {
  const rank = Math.max(0, Math.min(rankNames.length - 1, index))
  const sides = rank + 3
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
      <polygon points={polygon(sides, OUTER)} style={{ fill: color(""), stroke: color("-ink") }} strokeWidth={3} strokeLinejoin="round" />
      <polygon points={polygon(sides, INNER)} style={{ fill: color("-light") }} />
    </svg>
  )
}
