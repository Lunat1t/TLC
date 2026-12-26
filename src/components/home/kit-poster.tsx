import type { KitId } from "@/lib/kits"

const W = 120
const H = 160
const INK = "var(--bs-text)"

interface PosterSpec {
  title: string
  size: number
  sub: string
  /** Настоящий робот из этого набора с вырезанным фоном. */
  photo: string
  /** Автор и лицензия, если лицензия требует их показывать. Подробности: public/kit-posters/CREDITS.md. */
  credit?: string
}

const SPECS: Record<KitId, PosterSpec> = {
  "spike-ev3": { title: "SPIKE & EV3", size: 17, sub: "Prime · Mindstorms · LEGO", photo: "/kit-posters/spike.png" },
  wedo: { title: "WeDo", size: 28, sub: "2.0 · LEGO", photo: "/kit-posters/wedo.png" },
  arduino: { title: "Arduino", size: 22, sub: "Платы и датчики", photo: "/kit-posters/arduino.png", credit: "Фото: Simonwilmot, CC BY-SA 3.0" },
  vex: { title: "VEX", size: 34, sub: "V5 · Robotics", photo: "/kit-posters/vex.png", credit: "Фото: Noah Wulf, CC BY-SA 4.0" },
}

/** Постер набора: цветной фон, крупное название и фото робота из этого набора. */
export function KitPoster({ kit }: { kit: KitId }) {
  const { title, size, sub, photo, credit } = SPECS[kit]
  const combined = kit === "spike-ev3"
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="kit-poster" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      {combined ? (
        <>
          <rect width={W / 2} height={H} style={{ fill: "var(--bs-kit-spike)" }} />
          <rect x={W / 2} width={W / 2} height={H} style={{ fill: "var(--bs-kit-ev3)" }} />
        </>
      ) : (
        <rect width={W} height={H} style={{ fill: `var(--bs-kit-${kit})` }} />
      )}
      <text x="9" y={size + 12} style={{ fill: INK, fontSize: size, fontWeight: 700, letterSpacing: "-0.02em" }}>{title}</text>
      <text x="10" y={size + 24} style={{ fill: INK, fontSize: 7.5, fontWeight: 700, opacity: 0.7 }}>{sub}</text>
      {combined ? (
        <>
          <image href="/kit-posters/spike.png" x="4" y="64" width="56" height="87" preserveAspectRatio="xMidYMax meet" />
          <image href="/kit-posters/ev3.png" x="60" y="64" width="56" height="87" preserveAspectRatio="xMidYMax meet" />
        </>
      ) : (
        <image href={photo} x="5" y="64" width="110" height="87" preserveAspectRatio="xMidYMax meet" />
      )}
      {credit && <text x="60" y="157" textAnchor="middle" style={{ fill: INK, fontSize: 3.8, opacity: 0.75 }}>{credit}</text>}
    </svg>
  )
}
