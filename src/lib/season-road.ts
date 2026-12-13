/**
 * Дорога сезона в «Пути к прайму»: сезон соревнований (например, 2027) идёт по месяцам,
 * соревнования стоят на дороге большими станциями, между ними этапы подготовки.
 * Сезоны и соревнования пока описаны прямо здесь, в `SEASONS`: новый старт — новая станция в списке.
 * Здесь же расчёт дороги.
 * Даты — строки `ГГГГ-ММ-ДД` по времени Алматы, считаются целыми днями без часовых поясов.
 */

export interface SeasonStage {
  label: string
  /** Пусто, если известен только крайний срок («до 15 февраля»). */
  startsOn: string | null
  endsOn: string
  place: string
  /** Коротко: для кого этап и кто проходит дальше. Видно в карточке станции и в списке дат. */
  note?: string
  /** Свой срок заявки, если у этапа он отдельный (у разных лиг отбора разные сроки). */
  applyBy?: string
}

export interface SeasonPrepStep {
  title: string
  dueOn: string
}

export interface SeasonStation {
  id: string
  position: number
  /** Откуда взяты даты и регламент, чтобы их можно было перепроверить. */
  source: string
  title: string
  city: string
  applyBy: string | null
  rulesUrl: string | null
  rules: string[]
  stages: SeasonStage[]
  prep: SeasonPrepStep[]
}

export interface CompetitionSeason {
  id: string
  title: string
  startsOn: string
  endsOn: string
  stations: SeasonStation[]
}

const DAY_MS = 86_400_000
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

export const MONTHS = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"] as const
const MONTHS_GENITIVE = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"] as const

/** Номер дня с 1970-01-01 или null, если строка не дата. */
export function dayNumber(iso: string | null | undefined): number | null {
  const match = typeof iso === "string" ? ISO_DATE.exec(iso) : null
  if (!match) return null
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const time = Date.UTC(year, month - 1, day)
  const back = new Date(time)
  if (back.getUTCFullYear() !== year || back.getUTCMonth() !== month - 1 || back.getUTCDate() !== day) return null
  return time / DAY_MS
}

/** Сегодняшняя дата в Алматы (UTC+5, без перехода на летнее время). */
export function almatyToday(now: Date = new Date()): string {
  return new Date(now.getTime() + 5 * 3_600_000).toISOString().slice(0, 10)
}

export function daysWord(n: number): string {
  const abs = Math.abs(n) % 100
  const last = abs % 10
  if (abs >= 11 && abs <= 14) return "дней"
  if (last === 1) return "день"
  if (last >= 2 && last <= 4) return "дня"
  return "дней"
}

function dayAndMonth(iso: string): { day: number; month: number; year: number } {
  const [year, month, day] = iso.split("-").map(Number)
  return { day, month: month - 1, year }
}

/** «3 марта». */
export function formatDay(iso: string): string {
  const { day, month } = dayAndMonth(iso)
  return `${day} ${MONTHS_GENITIVE[month]}`
}

/** «30–31 января», «30 января – 2 февраля», «до 15 февраля», «4 марта». */
export function formatStageDates(stage: Pick<SeasonStage, "startsOn" | "endsOn">): string {
  if (!stage.startsOn) return `до ${formatDay(stage.endsOn)}`
  if (stage.startsOn === stage.endsOn) return formatDay(stage.endsOn)
  const start = dayAndMonth(stage.startsOn)
  const end = dayAndMonth(stage.endsOn)
  if (start.month === end.month && start.year === end.year) return `${start.day}–${end.day} ${MONTHS_GENITIVE[end.month]}`
  return `${formatDay(stage.startsOn)} – ${formatDay(stage.endsOn)}`
}

/** Сезон на экране: идущий сейчас, иначе ближайший будущий, иначе последний прошедший. */
export function pickSeason(seasons: readonly CompetitionSeason[], today: string): CompetitionSeason | null {
  return (
    seasons.find((season) => season.startsOn <= today && today <= season.endsOn) ??
    seasons.find((season) => season.startsOn > today) ??
    seasons[seasons.length - 1] ??
    null
  )
}

function stageDay(stage: SeasonStage): number {
  return dayNumber(stage.startsOn ?? stage.endsOn) ?? 0
}

export function sortedStages(station: SeasonStation): SeasonStage[] {
  return [...station.stages].sort((a, b) => stageDay(a) - stageDay(b))
}

/** День станции на дороге — начало её самого раннего этапа. */
export function stationDay(station: SeasonStation): number {
  const stages = sortedStages(station)
  return stages.length ? stageDay(stages[0]) : 0
}

export type RoadEventKind = "station" | "stage" | "apply" | "prep"

export interface RoadEvent {
  key: string
  kind: RoadEventKind
  stationId: string
  /** Номер станции по порядку: от него зависит цвет. */
  stationIndex: number
  title: string
  label: string
  date: string
  /** Место на дороге от 0 до 1. */
  at: number
  past: boolean
}

export interface RoadMonth {
  key: string
  title: string
  year: number
  /** Доля дороги, которую занимает месяц. */
  share: number
  past: boolean
  current: boolean
}

export interface SeasonRoad {
  season: CompetitionSeason
  today: string
  todayAt: number
  phase: "before" | "during" | "after"
  months: RoadMonth[]
  events: RoadEvent[]
  /** Ближайшая станция или этап, ещё не прошедшие. */
  next: { event: RoadEvent; days: number } | null
  /** Ближайшее дело: заявка или этап подготовки. */
  nextStep: { event: RoadEvent; days: number } | null
}

/** Раскладывает сезон по дороге: месяцы, станции, этапы, заявки и подготовка, точка «сегодня». */
export function computeSeasonRoad(season: CompetitionSeason, today: string): SeasonRoad {
  const start = dayNumber(season.startsOn) ?? 0
  const end = Math.max(start, dayNumber(season.endsOn) ?? start)
  const total = end - start + 1
  const now = dayNumber(today) ?? start
  const at = (iso: string) => Math.min(1, Math.max(0, ((dayNumber(iso) ?? start) - start + 0.5) / total))

  const months: RoadMonth[] = []
  const first = dayAndMonth(season.startsOn)
  let year = first.year
  let month = first.month
  for (let guard = 0; guard < 36; guard += 1) {
    const monthStart = Date.UTC(year, month, 1) / DAY_MS
    if (monthStart > end) break
    const monthEnd = Date.UTC(year, month + 1, 1) / DAY_MS - 1
    const from = Math.max(start, monthStart)
    const to = Math.min(end, monthEnd)
    months.push({
      key: `${year}-${String(month + 1).padStart(2, "0")}`,
      title: MONTHS[month],
      year,
      share: (to - from + 1) / total,
      past: to < now,
      current: from <= now && now <= to,
    })
    month += 1
    if (month > 11) {
      month = 0
      year += 1
    }
  }

  const events: RoadEvent[] = []
  const stations = [...season.stations].sort((a, b) => stationDay(a) - stationDay(b) || a.position - b.position)
  stations.forEach((station, stationIndex) => {
    // Этап из нескольких дней прошёл, только когда прошёл его последний день.
    const push = (kind: RoadEventKind, key: string, title: string, label: string, iso: string, lastIso = iso) =>
      events.push({ key: `${station.id}:${key}`, kind, stationId: station.id, stationIndex, title, label, date: iso, at: at(iso), past: (dayNumber(lastIso) ?? 0) < now })
    const stages = sortedStages(station)
    stages.forEach((stage, index) => {
      // Главная станция — последний этап (финал). Этап «до 15 февраля» стоит на дороге в день срока, этап с датами — в первый день.
      push(index === stages.length - 1 ? "station" : "stage", `stage-${index}`, station.title, stage.label, stage.startsOn ?? stage.endsOn, stage.endsOn)
    })
    stages.forEach((stage, index) => {
      if (stage.applyBy) push("apply", `apply-${index}`, station.title, `Заявка: ${stage.label}`, stage.applyBy)
    })
    if (station.applyBy) push("apply", "apply", station.title, "Заявка", station.applyBy)
    station.prep.forEach((step, index) => push("prep", `prep-${index}`, station.title, step.title, step.dueOn))
  })
  events.sort((a, b) => a.date.localeCompare(b.date) || kindOrder(a.kind) - kindOrder(b.kind))

  const ahead = (kinds: RoadEventKind[]) => {
    const event = events.find((item) => kinds.includes(item.kind) && !item.past)
    return event ? { event, days: (dayNumber(event.date) ?? now) - now } : null
  }

  return {
    season,
    today,
    todayAt: Math.min(1, Math.max(0, (now - start + 0.5) / total)),
    phase: now < start ? "before" : now > end ? "after" : "during",
    months,
    events,
    next: ahead(["station", "stage"]),
    nextStep: ahead(["apply", "prep"]),
  }
}

function kindOrder(kind: RoadEventKind): number {
  return { prep: 0, apply: 1, stage: 2, station: 3 }[kind]
}

/** «через 48 дней», «завтра», «сегодня». */
export function inDays(days: number): string {
  if (days <= 0) return "сегодня"
  if (days === 1) return "завтра"
  return `через ${days} ${daysWord(days)}`
}

/**
 * Сезон 2027. Даты Robotek Grand Tournament 2027 — из письма РНПЦ «Дарын» № 01-01/106 от 16.10.2026
 * и письма «Астана дарыны» № 888/02-06 от 09.12.2026 (городской отбор лиги «Дарын» в Астане), регламент — правила категории «Роботек» (2014–2018 г. р.). Этапы подготовки — план кружка, их можно менять.
 */
const SEASON_2027: CompetitionSeason = {
  id: "season-2027",
  title: "Сезон 2027",
  startsOn: "2026-12-01",
  endsOn: "2027-12-31",
  stations: [
    {
      id: "robotek-2027",
      position: 0,
      source: "Письма РНПЦ «Дарын» № 01-01/106 от 16.10.2026 и «Астана дарыны» № 888/02-06 от 09.12.2026, регламент категории «Роботек»",
      title: "Robotek Grand Tournament 2027",
      city: "Астана",
      applyBy: null,
      rulesUrl: null,
      rules: [
        "Категория «Роботек»: участники 2014–2018 года рождения, команда из 1–2 человек.",
        "Робот автономный, не больше 25 × 25 × 25 см и не тяжелее 1 кг.",
        "Поле 2300 × 1600 мм, белое, чёрная линия 25 мм.",
        "Робот едет только по линии и переставляет кубики 30 мм (красный и синий) между ячейками A и B.",
        "На попытку 3 минуты.",
        "Кубик целиком в квадрате 60 мм — +10 очков, касается края — +5.",
        "Перезапуск робота — минус 5 очков, все кубики возвращаются на старт.",
        "Засчитывается лучший тур, а не сумма туров.",
      ],
      stages: [
        {
          label: "Отбор Астаны, лига «Дарын»",
          startsOn: "2027-01-16",
          endsOn: "2027-01-17",
          place: "Астана",
          note: "Для госшкол и СЮТ Астаны. В финал проходит только 1 место.",
          applyBy: "2027-01-11",
        },
        {
          label: "Отбор, лига «Бірлік»",
          startsOn: "2027-01-30",
          endsOn: "2027-01-31",
          place: "Астана",
          note: "Для частных школ и кружков. В финал проходят 1–3 места.",
          applyBy: "2027-01-20",
        },
        {
          label: "Отборы лиги «Дарын» в регионах",
          startsOn: null,
          endsOn: "2027-02-15",
          place: "в регионах",
          note: "Для госшкол и СЮТ областей, даты назначает местный «Дарын». В финал проходит только 1 место.",
        },
        { label: "Финал", startsOn: "2027-03-03", endsOn: "2027-03-04", place: "Астана", note: "Общий для обеих лиг." },
      ],
      prep: [
        { title: "Робот уверенно едет по чёрной линии по кругу", dueOn: "2026-12-20" },
        { title: "Робот сворачивает к ячейкам A и B и возвращается на круг", dueOn: "2026-12-27" },
        { title: "Захват берёт кубик 30 мм и ставит его в квадрат 60 мм", dueOn: "2027-01-10" },
        { title: "Полный цикл из восьми шагов без перезапуска", dueOn: "2027-01-17" },
        { title: "Пробный заезд на 3 минуты со счётом, робот проходит проверку размеров", dueOn: "2027-01-24" },
        { title: "Разбор ошибок отбора и доработка робота", dueOn: "2027-02-14" },
        { title: "Пробный турнир в кружке перед финалом", dueOn: "2027-02-28" },
      ],
    },
  ],
}

/** Все сезоны по порядку. Станции внутри сезона дорога сама раскладывает по датам. */
export const SEASONS: readonly CompetitionSeason[] = [SEASON_2027]
