/**
 * Рисунки-подсказки к вопросам «Знания»: передача, рычаг, датчик, цикл и другие. База хранит
 * только короткое описание (`{kind: "gears", a: 12, b: 36}`), картинку собирает эта функция, поэтому
 * рисунки одинаковые везде и правятся в одном месте. Ответ на рисунке не показан: на нём условие задачи.
 */
export type KnowledgeVisual =
  | { kind: "gears"; a: number; b: number }
  | { kind: "gearChain"; count: number }
  | { kind: "wheel"; size: number }
  | { kind: "lever"; left: number; right: number; weight: number }
  | { kind: "distance"; cm: number }
  | { kind: "line"; offset: number }
  | { kind: "curve"; to: "left" | "right" }
  | { kind: "blocks"; lines: string[] }
  | { kind: "cam" }
  | { kind: "crank" }
  | { kind: "crane" }
  | { kind: "truss" }
  | { kind: "wave" }

export const KNOWLEDGE_VISUAL_KINDS = ["gears", "gearChain", "wheel", "lever", "distance", "line", "curve", "blocks", "cam", "crank", "crane", "truss", "wave"] as const

const INK = "#222222"
const PALE = "#e8ebdc"
const ACC = "#f5a524"
const BLUE = "#0ea5e9"
const BLUE_PALE = "#bae6fd"
const GREEN = "#16a34a"
const WHITE = "#ffffff"

const W = 360
const H = 180

const clamp = (value: unknown, min: number, max: number, fallback: number): number => {
  const n = Number(value)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}
const f = (n: number): string => String(Math.round(n * 10) / 10)

function esc(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}

function text(x: number, y: number, value: string, size = 14, anchor: "start" | "middle" | "end" = "middle", fill = INK): string {
  return `<text x="${f(x)}" y="${f(y)}" font-size="${size}" font-weight="700" text-anchor="${anchor}" fill="${fill}">${esc(value)}</text>`
}

function wrap(inner: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="system-ui, Arial, sans-serif"><rect width="${W}" height="${H}" rx="16" fill="#f7f8f2"/>${inner}</svg>`
}

function arrowHead(x: number, y: number, angle: number, color = INK, size = 8): string {
  const a1 = angle + Math.PI * 0.85
  const a2 = angle - Math.PI * 0.85
  return `<polygon points="${f(x)},${f(y)} ${f(x + size * Math.cos(a1))},${f(y + size * Math.sin(a1))} ${f(x + size * Math.cos(a2))},${f(y + size * Math.sin(a2))}" fill="${color}"/>`
}

function line(x1: number, y1: number, x2: number, y2: number, color = INK, width = 2, dash = ""): string {
  return `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`
}

function arrow(x1: number, y1: number, x2: number, y2: number, color = INK, width = 2): string {
  return line(x1, y1, x2, y2, color, width) + arrowHead(x2, y2, Math.atan2(y2 - y1, x2 - x1), color)
}

/** Дуга со стрелкой вокруг точки: по часовой стрелке. */
function spin(cx: number, cy: number, r: number, color = GREEN): string {
  const a0 = -Math.PI * 0.75
  const a1 = -Math.PI * 0.1
  const x0 = cx + r * Math.cos(a0)
  const y0 = cy + r * Math.sin(a0)
  const x1 = cx + r * Math.cos(a1)
  const y1 = cy + r * Math.sin(a1)
  return `<path d="M${f(x0)} ${f(y0)} A${f(r)} ${f(r)} 0 0 1 ${f(x1)} ${f(y1)}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round"/>${arrowHead(x1, y1, a1 + Math.PI / 2, color, 9)}`
}

function gearShape(cx: number, cy: number, teeth: number, r: number, rotation = 0, fill = PALE): string {
  const n = Math.max(6, Math.min(40, Math.round(teeth)))
  const step = (Math.PI * 2) / n
  const inner = r * 0.84
  const points: string[] = []
  for (let k = 0; k < n; k += 1) {
    const base = k * step + rotation
    for (const [shift, radius] of [[-0.28, inner], [-0.17, r], [0.17, r], [0.28, inner]] as const) {
      points.push(`${f(cx + radius * Math.cos(base + shift * step))},${f(cy + radius * Math.sin(base + shift * step))}`)
    }
  }
  return `<polygon points="${points.join(" ")}" fill="${fill}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r * 0.22)}" fill="${WHITE}" stroke="${INK}" stroke-width="2"/>`
}

function robot(x: number, y: number, w = 70, h = 36): string {
  return `<rect x="${f(x)}" y="${f(y)}" width="${w}" height="${h}" rx="8" fill="${BLUE_PALE}" stroke="${INK}" stroke-width="2"/>` +
    `<circle cx="${f(x + 16)}" cy="${f(y + h)}" r="11" fill="${INK}"/><circle cx="${f(x + w - 16)}" cy="${f(y + h)}" r="11" fill="${INK}"/>`
}

function gears(spec: { a: number; b: number }): string {
  const a = Math.round(clamp(spec.a, 6, 40, 12))
  const b = Math.round(clamp(spec.b, 6, 40, 36))
  const scale = Math.min(2.2, 66 / Math.max(a, b))
  const ra = Math.max(18, a * scale)
  const rb = Math.max(18, b * scale)
  const x1 = (W - 2 * (ra + rb)) / 2 + ra
  const x2 = x1 + ra + rb
  const cy = 80
  return wrap(
    gearShape(x1, cy, a, ra) + gearShape(x2, cy, b, rb, Math.PI / b, "#fde7b3") +
    spin(x1, cy, ra + 12) +
    text(14, 168, `ведущая: ${a} зуб.`, 13, "start") + text(W - 14, 168, `ведомая: ${b} зуб.`, 13, "end")
  )
}

function gearChain(spec: { count: number }): string {
  const count = Math.round(clamp(spec.count, 2, 5, 3))
  const r = 28
  const start = (W - (count - 1) * 2 * r) / 2
  let inner = ""
  for (let i = 0; i < count; i += 1) {
    const x = start + i * 2 * r
    inner += gearShape(x, 82, 12, r, i % 2 ? Math.PI / 12 : 0, i === 0 ? "#fde7b3" : PALE) + text(x, 87, String(i + 1), 16)
  }
  return wrap(inner + spin(start, 82, r + 12) + text(start, 150, "вращается так", 13))
}

function wheel(spec: { size: number }): string {
  const d = WHEEL_SIZES[Math.round(clamp(spec.size, 0, WHEEL_SIZES.length - 1, 2))].diameter / 10
  return wrap(
    `<circle cx="90" cy="88" r="46" fill="${INK}"/><circle cx="90" cy="88" r="36" fill="${PALE}" stroke="${WHITE}" stroke-width="2"/><circle cx="90" cy="88" r="4" fill="${INK}"/>` +
    line(54, 88, 126, 88, INK, 2, "4 4") + text(90, 72, `${d.toFixed(1)} см`, 13) +
    spin(90, 88, 60) +
    line(20, 134, 340, 134, INK, 3) +
    arrow(90, 152, 300, 152, ACC, 3) + text(195, 172, "сколько проехало?", 13)
  )
}

function lever(spec: { left: number; right: number; weight: number }): string {
  const left = Math.round(clamp(spec.left, 2, 30, 10))
  const right = Math.round(clamp(spec.right, 2, 30, 20))
  const unit = Math.min(8, 150 / Math.max(left, right))
  const fx = 180
  const x0 = fx - left * unit
  const x1 = fx + right * unit
  return wrap(
    `<polygon points="${fx - 18},138 ${fx + 18},138 ${fx},112" fill="${PALE}" stroke="${INK}" stroke-width="2"/>` +
    `<rect x="${f(x0)}" y="104" width="${f(x1 - x0)}" height="8" rx="3" fill="${ACC}" stroke="${INK}" stroke-width="2"/>` +
    `<rect x="${f(x0 - 4)}" y="68" width="40" height="36" rx="6" fill="${BLUE_PALE}" stroke="${INK}" stroke-width="2"/>` + text(x0 + 16, 92, `${spec.weight} кг`, 13) +
    arrow(x1, 66, x1, 100, GREEN, 3) + text(x1, 56, "сила ?", 13) +
    line(x0, 150, fx, 150, INK, 2) + line(fx, 150, x1, 150, INK, 2) +
    text((x0 + fx) / 2, 168, `${left} см`, 13) + text((fx + x1) / 2, 168, `${right} см`, 13)
  )
}

function distance(spec: { cm: number }): string {
  const cm = Math.round(clamp(spec.cm, 1, 200, 8))
  return wrap(
    robot(24, 70) + `<rect x="94" y="80" width="12" height="16" rx="3" fill="${ACC}" stroke="${INK}" stroke-width="2"/>` +
    [0, 1, 2].map((i) => `<path d="M${112 + i * 14} ${88 - 14 - i * 5} A${20 + i * 12} ${20 + i * 12} 0 0 1 ${112 + i * 14} ${88 + 14 + i * 5}" fill="none" stroke="${BLUE}" stroke-width="2.5" stroke-linecap="round"/>`).join("") +
    `<rect x="290" y="30" width="22" height="120" fill="${PALE}" stroke="${INK}" stroke-width="2"/>` +
    arrow(106, 140, 288, 140, INK, 2) + arrow(288, 140, 106, 140, INK, 2) + text(197, 130, `${cm} см`, 15)
  )
}

function lineSensor(spec: { offset: number }): string {
  const offset = Math.round(clamp(spec.offset, -60, 60, 0))
  const rx = 180 + offset
  return wrap(
    `<rect x="40" y="12" width="280" height="156" rx="10" fill="${WHITE}" stroke="${INK}" stroke-width="2"/>` +
    `<rect x="170" y="12" width="20" height="156" fill="${INK}"/>` +
    text(110, 30, "белое поле", 13) + text(260, 30, "чёрная линия", 13, "middle", INK) +
    `<rect x="${f(rx - 22)}" y="78" width="44" height="76" rx="8" fill="${BLUE_PALE}" stroke="${INK}" stroke-width="2"/>` +
    `<circle cx="${f(rx)}" cy="86" r="6" fill="${ACC}" stroke="${INK}" stroke-width="2"/>` +
    (offset !== 0 ? arrow(180, 70, rx, 70, "#dc2626", 3) + text((180 + rx) / 2, 60, "ошибка", 13, "middle", "#dc2626") : "")
  )
}

function curve(spec: { to: "left" | "right" }): string {
  const dir = spec.to === "right" ? 1 : -1
  const x = 180
  return wrap(
    `<rect x="${x - 26}" y="116" width="52" height="46" rx="8" fill="${BLUE_PALE}" stroke="${INK}" stroke-width="2"/>` +
    `<rect x="${x - 36}" y="124" width="10" height="30" rx="3" fill="${INK}"/><rect x="${x + 26}" y="124" width="10" height="30" rx="3" fill="${INK}"/>` +
    `<path d="M${x} 112 C${x} 70 ${x + dir * 30} 40 ${x + dir * 100} 24" fill="none" stroke="${ACC}" stroke-width="4" stroke-dasharray="7 6" stroke-linecap="round"/>` +
    arrowHead(x + dir * 100, 24, Math.atan2(-16, dir * 70), ACC, 12)
  )
}

const CONTROL = /^\s*(если|иначе|повтор|пока)/i

function blocks(spec: { lines: string[] }): string {
  const lines = spec.lines.slice(0, 6)
  const height = 14 + lines.length * 34
  const top = Math.max(8, (H - height) / 2)
  let inner = ""
  lines.forEach((raw, i) => {
    const indent = raw.length - raw.trimStart().length
    const fill = CONTROL.test(raw) ? ACC : BLUE_PALE
    const x = 40 + indent * 6
    inner += `<rect x="${x}" y="${f(top + 6 + i * 34)}" width="${280 - indent * 6}" height="28" rx="8" fill="${fill}" stroke="${INK}" stroke-width="2"/>` + text(x + 12, top + 25 + i * 34, raw.trim(), 14, "start")
  })
  return wrap(inner)
}

function cam(): string {
  return wrap(
    `<circle cx="170" cy="112" r="46" fill="${PALE}" stroke="${INK}" stroke-width="2.5"/><circle cx="188" cy="112" r="6" fill="${INK}"/>` +
    `<rect x="156" y="14" width="28" height="52" rx="4" fill="${BLUE_PALE}" stroke="${INK}" stroke-width="2"/>` +
    spin(188, 112, 64) + arrow(212, 36, 212, 14, GREEN, 3) + arrow(212, 44, 212, 66, GREEN, 3) +
    text(250, 118, "кулачок", 13, "start") + text(226, 44, "стержень", 13, "start")
  )
}

function crank(): string {
  const cx = 90
  const cy = 92
  const px = cx + 30 * Math.cos(0.7)
  const py = cy - 30 * Math.sin(0.7)
  return wrap(
    `<circle cx="${cx}" cy="${cy}" r="42" fill="${PALE}" stroke="${INK}" stroke-width="2.5"/><circle cx="${cx}" cy="${cy}" r="5" fill="${INK}"/>` +
    spin(cx, cy, 56) + line(px, py, 250, cy, INK, 5) + `<circle cx="${f(px)}" cy="${f(py)}" r="6" fill="${ACC}" stroke="${INK}" stroke-width="2"/>` +
    `<rect x="248" y="${cy - 14}" width="54" height="28" rx="6" fill="${BLUE_PALE}" stroke="${INK}" stroke-width="2"/><line x1="216" y1="${cy + 22}" x2="340" y2="${cy + 22}" stroke="${INK}" stroke-width="3"/>` +
    text(cx, 164, "диск", 13) + text(150, 70, "шатун", 13, "start") + text(300, 74, "стержень", 13, "end")
  )
}

function crane(): string {
  return wrap(
    line(16, 160, 344, 160, INK, 3) +
    `<rect x="110" y="140" width="100" height="20" rx="4" fill="${PALE}" stroke="${INK}" stroke-width="2"/>` +
    `<rect x="152" y="52" width="16" height="88" fill="${PALE}" stroke="${INK}" stroke-width="2"/>` +
    line(160, 56, 300, 66, INK, 8) + line(300, 66, 300, 100, INK, 2) +
    `<rect x="280" y="100" width="40" height="34" rx="5" fill="${BLUE_PALE}" stroke="${INK}" stroke-width="2"/>` + text(300, 122, "груз", 13) +
    text(160, 178, "основание", 12) + text(84, 70, "кран", 14) + arrow(112, 70, 150, 84, INK, 2)
  )
}

function truss(): string {
  return wrap(
    `<polygon points="30,130 90,130 120,50 60,50" fill="none" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>` +
    `<polygon points="30,130 90,130 90,50 30,50" fill="none" stroke="${INK}" stroke-width="2" stroke-dasharray="6 5"/>` +
    [[30, 130], [90, 130], [120, 50], [60, 50]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="${ACC}" stroke="${INK}" stroke-width="2"/>`).join("") +
    arrow(70, 36, 112, 36, GREEN, 2) + text(75, 160, "рамка «ходит»", 13) +
    `<polygon points="220,130 330,130 275,50" fill="none" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>` +
    [[220, 130], [330, 130], [275, 50]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="${ACC}" stroke="${INK}" stroke-width="2"/>`).join("") +
    text(275, 160, "держит форму", 13)
  )
}

function wave(): string {
  let path = ""
  for (let x = 40; x <= 320; x += 4) {
    const y = 90 + Math.sin((x - 40) / 18) * (44 * Math.exp(-(x - 40) / 260) + 10)
    path += `${x === 40 ? "M" : "L"}${f(x)} ${f(y)} `
  }
  return wrap(
    arrow(30, 150, 340, 150, INK, 2) + arrow(30, 150, 30, 20, INK, 2) +
    line(40, 90, 330, 90, GREEN, 3, "7 6") + `<path d="${path}" fill="none" stroke="${BLUE}" stroke-width="3.5" stroke-linecap="round"/>` +
    text(330, 76, "линия", 13, "end", GREEN) + text(330, 168, "время", 12, "end") + text(40, 14, "робот", 12, "start")
  )
}

/** Шестерни из каталога LDraw, которые есть в тесте: число зубьев. */
export const GEAR_TEETH = [8, 16, 24, 40] as const
/** Колёса из каталога LDraw: малое, среднее, большое. Диаметр шины, мм. */
export const WHEEL_SIZES = [
  { name: "Малое", rim: "6014b", tyre: "3641", diameter: 14.4 },
  { name: "Среднее", rim: "55982", tyre: "6015", diameter: 20 },
  { name: "Большое", rim: "55982", tyre: "6578", diameter: 30.4 },
] as const

function nearestTeeth(value: unknown, fallback: number): number {
  const n = Number(value)
  const target = Number.isFinite(n) ? n : fallback
  return GEAR_TEETH.reduce((best, teeth) => (Math.abs(teeth - target) < Math.abs(best - target) ? teeth : best), GEAR_TEETH[0])
}

/** Описание рисунка из базы: неизвестные виды и мусор отбрасываются. */
export function parseKnowledgeVisual(raw: unknown): KnowledgeVisual | null {
  if (!raw || typeof raw !== "object") return null
  const v = raw as Record<string, unknown>
  switch (v.kind) {
    case "gears": return { kind: "gears", a: nearestTeeth(v.a, 8), b: nearestTeeth(v.b, 24) }
    case "gearChain": return { kind: "gearChain", count: clamp(v.count, 2, 5, 3) }
    case "wheel": return { kind: "wheel", size: Math.round(clamp(v.size, 0, WHEEL_SIZES.length - 1, 2)) }
    case "lever": return { kind: "lever", left: clamp(v.left, 2, 30, 10), right: clamp(v.right, 2, 30, 20), weight: clamp(v.weight, 1, 20, 1) }
    case "distance": return { kind: "distance", cm: clamp(v.cm, 1, 200, 8) }
    case "line": return { kind: "line", offset: clamp(v.offset, -60, 60, 0) }
    case "curve": return { kind: "curve", to: v.to === "right" ? "right" : "left" }
    case "blocks": {
      const lines = (Array.isArray(v.lines) ? v.lines : []).filter((l): l is string => typeof l === "string" && l.trim() !== "").map((l) => l.slice(0, 40)).slice(0, 6)
      return lines.length > 0 ? { kind: "blocks", lines } : null
    }
    case "cam": return { kind: "cam" }
    case "crank": return { kind: "crank" }
    case "crane": return { kind: "crane" }
    case "truss": return { kind: "truss" }
    case "wave": return { kind: "wave" }
    default: return null
  }
}

/** Рисунок как SVG-строка. Показывается через `<img src="data:…">`, где скрипты не работают. */
export function renderKnowledgeVisual(visual: KnowledgeVisual): string {
  switch (visual.kind) {
    case "gears": return gears(visual)
    case "gearChain": return gearChain(visual)
    case "wheel": return wheel(visual)
    case "lever": return lever(visual)
    case "distance": return distance(visual)
    case "line": return lineSensor(visual)
    case "curve": return curve(visual)
    case "blocks": return blocks(visual)
    case "cam": return cam()
    case "crank": return crank()
    case "crane": return crane()
    case "truss": return truss()
    case "wave": return wave()
  }
}

export function knowledgeVisualSrc(visual: KnowledgeVisual): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(renderKnowledgeVisual(visual))}`
}

/** Короткое описание рисунка для программ чтения с экрана. */
export const KNOWLEDGE_VISUAL_ALT: Record<KnowledgeVisual["kind"], string> = {
  gears: "Рисунок: две сцепленные шестерни с числом зубьев",
  gearChain: "Рисунок: цепочка сцепленных шестерён",
  wheel: "Рисунок: колесо на полу и вопрос, сколько оно проехало",
  lever: "Рисунок: рычаг с грузом и длинами плеч",
  distance: "Рисунок: робот с датчиком расстояния и стена",
  line: "Рисунок: робот с датчиком над чёрной линией",
  curve: "Рисунок: робот и дуга, по которой он едет",
  blocks: "Рисунок: блоки программы",
  cam: "Рисунок: кулачок и стержень",
  crank: "Рисунок: диск, шатун и стержень",
  crane: "Рисунок: кран с грузом",
  truss: "Рисунок: рамка, которая перекашивается, и жёсткий треугольник",
  wave: "Рисунок: график, где робот колеблется около линии",
}
