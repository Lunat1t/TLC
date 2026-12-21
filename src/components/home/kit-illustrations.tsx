import { useId } from "react"

/**
 * Плоские картинки хабов и плат для WeDo, Arduino и VEX в том же стиле и размере (120×168, вид сверху),
 * что картинки SPIKE и EV3 на странице «Программы» ([hub-illustrations.tsx](../lab/hub-illustrations.tsx)).
 */
const SVG = { viewBox: "0 0 120 168", className: "program-picker-svg", fill: "none", xmlns: "http://www.w3.org/2000/svg", "aria-hidden": true } as const
const LINE = "#CBD5E1"

export function WedoHubIllustration() {
  return (
    <svg {...SVG}>
      <rect x="10" y="4.75" width="100" height="158.5" rx="22" fill="#FFFFFF" stroke={LINE} strokeWidth="1.5" />
      {/* два порта на узкой стороне */}
      <rect x="22" y="4.75" width="30" height="12" rx="4" fill="#475569" />
      <rect x="68" y="4.75" width="30" height="12" rx="4" fill="#475569" />
      <rect x="27" y="4.75" width="20" height="5" rx="2" fill="#1E293B" />
      <rect x="73" y="4.75" width="20" height="5" rx="2" fill="#1E293B" />
      {/* шипы */}
      {[0, 1, 2].flatMap((c) => [0, 1].map((r) => (
        <circle key={`s${c}${r}`} cx={36 + c * 24} cy={34 + r * 18} r="5.5" fill="#F1F5F9" stroke={LINE} strokeWidth="1.2" />
      )))}
      {/* кнопка со светодиодом */}
      <circle cx="60" cy="88" r="27" fill="#F8FAFC" stroke={LINE} strokeWidth="1.5" />
      <circle cx="60" cy="88" r="19" fill="#7ED957" stroke="#4FA52F" strokeWidth="2.5" />
      <circle cx="60" cy="88" r="9" fill="#E7F9DC" />
      {/* крышка батарейного отсека */}
      <rect x="24" y="126" width="72" height="26" rx="8" fill="#EEF2F6" stroke={LINE} strokeWidth="1.2" />
      <rect x="40" y="136" width="40" height="6" rx="3" fill="#CBD5E1" />
    </svg>
  )
}

export function ArduinoBoardIllustration() {
  return (
    <svg {...SVG}>
      <rect x="12" y="6" width="96" height="156" rx="6" fill="#13A3A8" stroke="#0B7478" strokeWidth="1.5" />
      {/* USB-B и разъём питания */}
      <rect x="22" y="0" width="30" height="34" rx="2" fill="#D1D7DD" stroke="#94A3B8" strokeWidth="1.5" />
      <rect x="29" y="8" width="16" height="18" rx="1" fill="#94A3B8" />
      <rect x="72" y="0" width="28" height="30" rx="2" fill="#2B2F33" />
      <rect x="80" y="8" width="12" height="14" rx="6" fill="#0F1114" />
      {/* колодки с гнёздами */}
      <rect x="16" y="44" width="8" height="108" rx="1.5" fill="#23272B" />
      <rect x="96" y="44" width="8" height="108" rx="1.5" fill="#23272B" />
      {Array.from({ length: 12 }).map((_, i) => (
        <g key={i}><circle cx="20" cy={50 + i * 8.6} r="1.8" fill="#4B535C" /><circle cx="100" cy={50 + i * 8.6} r="1.8" fill="#4B535C" /></g>
      ))}
      {/* главный чип с ножками */}
      <rect x="40" y="76" width="40" height="66" rx="2.5" fill="#1B1E22" stroke="#0F1114" strokeWidth="1" />
      {Array.from({ length: 14 }).map((_, i) => (
        <g key={i}><rect x="36" y={79 + i * 4.5} width="4" height="2" fill="#B8C0C8" /><rect x="80" y={79 + i * 4.5} width="4" height="2" fill="#B8C0C8" /></g>
      ))}
      <circle cx="47" cy="83" r="2" fill="#3A4047" />
      {/* малый чип, кнопка сброса, светодиод, кварц */}
      <rect x="44" y="46" width="22" height="22" rx="2" fill="#1B1E22" />
      <circle cx="32" cy="50" r="6.5" fill="#E0443E" stroke="#A92D29" strokeWidth="1.5" />
      <rect x="66" y="150" width="10" height="5" rx="1" fill="#FFC933" />
      <rect x="53" y="146" width="14" height="6" rx="2" fill="#D1D7DD" stroke="#94A3B8" strokeWidth="1" />
    </svg>
  )
}

export function VexBrainIllustration() {
  const clipId = useId()
  return (
    <svg {...SVG}>
      <defs><clipPath id={clipId}><rect x="6" y="4" width="108" height="160" rx="10" /></clipPath></defs>
      <g clipPath={`url(#${clipId})`}>
        <rect x="6" y="4" width="108" height="160" rx="10" fill="#3B3F46" />
        {/* большой сенсорный экран */}
        <rect x="14" y="12" width="92" height="92" rx="7" fill="#1A2530" />
        <rect x="20" y="18" width="80" height="80" rx="4" fill="#243546" />
        <path d="M42 40 L60 76 L78 40" stroke="#E8383D" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
        {/* порты: два ряда */}
        {Array.from({ length: 10 }).map((_, i) => (
          <rect key={i} x={14 + i * 9.4} y="112" width="7" height="9" rx="1.5" fill="#D7DADD" />
        ))}
        {Array.from({ length: 10 }).map((_, i) => (
          <rect key={i} x={14 + i * 9.4} y="126" width="7" height="9" rx="1.5" fill="#D7DADD" />
        ))}
        {/* кнопка питания и красная полоса */}
        <circle cx="30" cy="150" r="8" fill="#2B2F35" stroke="#6B7280" strokeWidth="2" />
        <rect x="6" y="143" width="108" height="21" fill="#2F3238" />
        <rect x="64" y="146" width="40" height="15" rx="4" fill="#E8383D" />
        <circle cx="30" cy="154" r="7" fill="#2B2F35" stroke="#7B828B" strokeWidth="2" />
      </g>
      <rect x="6.75" y="4.75" width="106.5" height="158.5" rx="9.5" stroke="#1F2227" strokeWidth="1.5" />
    </svg>
  )
}
