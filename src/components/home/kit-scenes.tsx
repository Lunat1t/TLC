import type { CSSProperties, ReactNode } from "react"
import type { KitId } from "@/lib/kits"

/** Сцены рисуются в одной системе координат; рамка подстраивает их под экран. */
export const SCENE_W = 320
export const SCENE_H = 240

const INK = "var(--bs-text)"
const MAT = "var(--bs-card)"
const LINE = "var(--bs-line)"

/** Робот сверху: корпус в цвет набора, два колеса и датчик спереди. Смотрит вправо, центр в (0, 0). */
function Robot({ kit }: { kit: KitId }) {
  return (
    <g>
      <rect x="-14" y="-22" width="22" height="8" rx="3" fill={INK} />
      <rect x="-14" y="14" width="22" height="8" rx="3" fill={INK} />
      <rect x="-18" y="-15" width="34" height="30" rx="7" style={{ fill: `var(--bs-kit-${kit})` } as CSSProperties} stroke={INK} strokeWidth="2.5" />
      <rect x="14" y="-6" width="8" height="12" rx="2" fill={INK} />
      <circle cx="-4" cy="0" r="4" fill={INK} opacity=".35" />
    </g>
  )
}

/** SPIKE: робот едет по чёрной линии по кругу, как на тренировке по датчику цвета. */
function LineFollow({ kit, still }: { kit: KitId; still: boolean }) {
  const loop = "M100 70 H220 A50 50 0 0 1 220 170 H100 A50 50 0 0 1 100 70 Z"
  return (
    <>
      <rect x="20" y="30" width="280" height="180" rx="14" fill={MAT} stroke={LINE} strokeWidth="2" />
      <path id={`loop-${kit}`} d={loop} fill="none" stroke={INK} strokeWidth="9" />
      <rect x="150" y="62" width="4" height="16" fill={MAT} />
      <g transform={still ? "translate(100 70)" : undefined}>
        {!still && (
          <animateMotion dur="7s" repeatCount="indefinite" rotate="auto">
            <mpath href={`#loop-${kit}`} />
          </animateMotion>
        )}
        <Robot kit={kit} />
      </g>
    </>
  )
}

/** Толкает предмет в зону и возвращается: куб у EV3 (как на Роботеке), мяч в ворота у VEX. */
function PushToZone({ kit, still, ball }: { kit: KitId; still: boolean; ball: boolean }) {
  const y = 120
  const robot = "60;118;228;228;60"
  const timing = "0;0.25;0.6;0.75;1"
  return (
    <>
      <rect x="20" y="30" width="280" height="180" rx="14" fill={MAT} stroke={LINE} strokeWidth="2" />
      {ball ? (
        <g fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round">
          <path d="M244 84 H286 V156 H244" />
        </g>
      ) : (
        <rect x="236" y="86" width="52" height="68" rx="6" fill="var(--bs-reward)" stroke={INK} strokeWidth="2.5" strokeDasharray="7 5" />
      )}
      <g transform={still ? `translate(150 ${y})` : undefined}>
        {!still && (
          <>
            <animateTransform attributeName="transform" type="translate" dur="5s" repeatCount="indefinite"
              values={`150 ${y};150 ${y};260 ${y};260 ${y};150 ${y};150 ${y}`} keyTimes="0;0.25;0.6;0.8;0.81;1" />
            <animate attributeName="opacity" dur="5s" repeatCount="indefinite" values="1;1;0;0;1" keyTimes="0;0.75;0.8;0.95;1" />
          </>
        )}
        {ball ? <circle r="12" fill={MAT} stroke={INK} strokeWidth="3" /> : <rect x="-12" y="-12" width="24" height="24" rx="3" style={{ fill: `var(--bs-kit-${kit})` } as CSSProperties} stroke={INK} strokeWidth="2.5" />}
      </g>
      <g transform={still ? `translate(118 ${y})` : undefined}>
        {!still && (
          <animateTransform attributeName="transform" type="translate" dur="5s" repeatCount="indefinite"
            values={robot.split(";").map((x) => `${x} ${y}`).join(";")} keyTimes={timing} />
        )}
        <Robot kit={kit} />
      </g>
    </>
  )
}

/** WeDo: вертушка на моторе, как первая модель набора. */
function Spinner({ kit, still }: { kit: KitId; still: boolean }) {
  return (
    <>
      <rect x="20" y="30" width="280" height="180" rx="14" fill={MAT} stroke={LINE} strokeWidth="2" />
      <rect x="146" y="120" width="28" height="74" rx="4" fill={INK} />
      <rect x="112" y="186" width="96" height="16" rx="4" style={{ fill: `var(--bs-kit-${kit})` } as CSSProperties} stroke={INK} strokeWidth="2.5" />
      <g transform="translate(160 110)">
        <g>
          {!still && <animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="2.4s" repeatCount="indefinite" />}
          {[0, 90, 180, 270].map((a) => (
            <rect key={a} x="6" y="-9" width="62" height="18" rx="9" transform={`rotate(${a})`} style={{ fill: `var(--bs-kit-${kit})` } as CSSProperties} stroke={INK} strokeWidth="2.5" />
          ))}
          <circle r="11" fill={MAT} stroke={INK} strokeWidth="3" />
        </g>
      </g>
    </>
  )
}

/** Arduino: плата и светофор, огни зажигаются по очереди. */
function TrafficLight({ kit, still }: { kit: KitId; still: boolean }) {
  const lights = ["var(--bs-kit-vex)", "var(--bs-reward)", "var(--bs-kit-wedo)"]
  return (
    <>
      <rect x="20" y="30" width="280" height="180" rx="14" fill={MAT} stroke={LINE} strokeWidth="2" />
      <rect x="54" y="88" width="120" height="84" rx="8" style={{ fill: `var(--bs-kit-${kit})` } as CSSProperties} stroke={INK} strokeWidth="2.5" />
      {Array.from({ length: 8 }).map((_, i) => <rect key={i} x={64 + i * 13} y="96" width="7" height="7" rx="1" fill={INK} />)}
      <rect x="88" y="122" width="40" height="30" rx="3" fill={INK} opacity=".8" />
      <path d="M174 110 C200 110 200 96 222 96 M174 130 C204 130 204 130 222 130 M174 150 C200 150 200 164 222 164" fill="none" stroke={INK} strokeWidth="3" />
      <rect x="216" y="70" width="60" height="122" rx="12" fill={INK} />
      {lights.map((color, i) => (
        <circle key={color} cx="246" cy={96 + i * 34} r="13" fill={color} stroke={MAT} strokeWidth="2" opacity={still ? 1 : 0.25}>
          {!still && <animate attributeName="opacity" dur="3s" repeatCount="indefinite" values="1;1;0.25;0.25" keyTimes={`0;0.32;0.34;1`} begin={`${i}s`} />}
        </circle>
      ))}
    </>
  )
}

const SCENES: Record<KitId, (props: { kit: KitId; still: boolean }) => ReactNode> = {
  spike: LineFollow,
  ev3: (props) => <PushToZone {...props} ball={false} />,
  wedo: Spinner,
  arduino: TrafficLight,
  vex: (props) => <PushToZone {...props} ball />,
}

/** Мини-сцена набора. `still` — без анимации («меньше движения» и лёгкий режим). */
export function KitScene({ kit, still }: { kit: KitId; still: boolean }) {
  const Scene = SCENES[kit]
  return (
    <svg viewBox={`0 0 ${SCENE_W} ${SCENE_H}`} className="kit-scene" aria-hidden="true" preserveAspectRatio="xMidYMid meet">
      <Scene kit={kit} still={still} />
    </svg>
  )
}
