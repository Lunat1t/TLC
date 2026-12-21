import type { CSSProperties, ReactNode } from "react"
import { Ev3HubIllustration, SpikeHubIllustration } from "@/components/lab/hub-illustrations"
import type { KitId } from "@/lib/kits"
import { ArduinoBoardIllustration, VexBrainIllustration, WedoHubIllustration } from "./kit-illustrations"

const W = 120
const H = 160
const SOFT = "color-mix(in srgb, var(--bs-card) 42%, transparent)"
const INK = "var(--bs-text)"

interface PosterSpec {
  title: string
  size: number
  sub: string
  /** Узор на фоне: рисуется под названием и хабом. */
  pattern: ReactNode
  art: () => ReactNode
  /** Положение хаба: центр по x, y и масштаб, наклон в градусах. */
  at: { x: number; y: number; scale: number; tilt: number }
}

const dots = (cols: number, rows: number, x: number, y: number, step: number, r: number) =>
  Array.from({ length: cols * rows }).map((_, i) => (
    <rect key={i} x={x + (i % cols) * step} y={y + Math.floor(i / cols) * step} width={r} height={r} rx={r * 0.25} fill={SOFT} />
  ))

const SPECS: Record<KitId, PosterSpec> = {
  spike: {
    title: "SPIKE", size: 25, sub: "Prime · LEGO",
    pattern: <g>{dots(5, 5, 62, 56, 10, 7)}</g>,
    art: SpikeHubIllustration, at: { x: 60, y: 128, scale: 0.78, tilt: -7 },
  },
  ev3: {
    title: "EV3", size: 34, sub: "Mindstorms · LEGO",
    pattern: <g>{[0, 1, 2, 3].map((i) => <rect key={i} x={-20 + i * 26} y="150" width="12" height="150" rx="2" fill={SOFT} transform={`rotate(32 ${60} ${100})`} />)}</g>,
    art: Ev3HubIllustration, at: { x: 62, y: 132, scale: 0.8, tilt: 6 },
  },
  wedo: {
    title: "WeDo", size: 26, sub: "2.0 · LEGO",
    pattern: <g fill="none" stroke={SOFT} strokeWidth="4">{[22, 38, 54].map((r) => <circle key={r} cx="60" cy="112" r={r} />)}</g>,
    art: WedoHubIllustration, at: { x: 60, y: 128, scale: 0.78, tilt: -5 },
  },
  arduino: {
    title: "Arduino", size: 19, sub: "Платы и датчики",
    pattern: (
      <g fill="none" stroke={SOFT} strokeWidth="2.2" strokeLinejoin="round">
        <path d="M0 70 H28 L40 82 H70" /><path d="M120 92 H96 L84 80 H60" /><path d="M0 118 H22 L34 130" /><path d="M120 120 H100 L88 132" />
        <g fill={SOFT} stroke="none"><circle cx="70" cy="82" r="3" /><circle cx="60" cy="80" r="3" /><circle cx="34" cy="130" r="3" /><circle cx="88" cy="132" r="3" /></g>
      </g>
    ),
    art: ArduinoBoardIllustration, at: { x: 60, y: 130, scale: 0.78, tilt: 7 },
  },
  vex: {
    title: "VEX", size: 34, sub: "V5 · Robotics",
    pattern: <g fill="none" stroke={SOFT} strokeWidth="6" strokeLinejoin="round" strokeLinecap="round">{[0, 1, 2].map((i) => <path key={i} d={`M12 ${66 + i * 22} L60 ${100 + i * 22} L108 ${66 + i * 22}`} />)}</g>,
    art: VexBrainIllustration, at: { x: 60, y: 132, scale: 0.8, tilt: -6 },
  },
}

/** Постер набора: цветной фон, крупное название, узор и хаб, выходящий за нижний край кадра. */
export function KitPoster({ kit }: { kit: KitId }) {
  const spec = SPECS[kit]
  const Art = spec.art
  const { x, y, scale, tilt } = spec.at
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="kit-poster" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <rect width={W} height={H} style={{ fill: `var(--bs-kit-${kit})` } as CSSProperties} />
      {spec.pattern}
      <text x="9" y={spec.size + 12} style={{ fill: INK, fontSize: spec.size, fontWeight: 700, letterSpacing: "-0.02em" }}>{spec.title}</text>
      <text x="10" y={spec.size + 24} style={{ fill: INK, fontSize: 7.5, fontWeight: 700, opacity: 0.7 }}>{spec.sub}</text>
      <g transform={`translate(${x} ${y}) rotate(${tilt}) scale(${scale}) translate(-60 -84)`} className="kit-poster-art"><Art /></g>
    </svg>
  )
}
