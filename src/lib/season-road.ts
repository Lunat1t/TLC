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
  /** Этап за рубежом. На дороге и в карточке помечается как международный. */
  international?: boolean
  /**
   * Организатор назвал только месяц: `startsOn` — первое число, `endsOn` — последнее.
   * На дороге этап стоит в середине месяца с подписью «точная дата ожидается» и не попадает в отсчёт дней.
   */
  approximate?: "month"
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
  /** Короткое имя для дороги, где мало места («Роботек» вместо полного названия). */
  short?: string
  city: string
  applyBy: string | null
  rulesUrl: string | null
  rules: string[]
  /** Пусто, пока даты не объявлены: тогда станция стоит не на дороге, а в блоке «Даты ожидаются». */
  stages: SeasonStage[]
  /** Почему дат нет и что известно о прошлом сезоне. Нужно, если `stages` пустой. */
  pending?: string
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

/** «30–31 января», «30 января – 2 февраля», «до 15 февраля», «4 марта», «июнь, точная дата ожидается». */
export function formatStageDates(stage: Pick<SeasonStage, "startsOn" | "endsOn" | "approximate">): string {
  if (stage.approximate === "month") return `${MONTHS[dayAndMonth(stage.endsOn).month]}, точная дата ожидается`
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
  /** Короткое имя станции для дороги. */
  short: string
  label: string
  date: string
  /** Даты для подписи: «5–9 января», «до 15 февраля», «июнь, точная дата ожидается». */
  dateText: string
  place: string
  note: string
  international: boolean
  approximate: boolean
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
  /** Длина дороги в днях с учётом раздвижки станций (см. `STATION_GAP_DAYS`). */
  length: number
  /** Порядок станций, от него зависит цвет: сначала станции с датами, потом ждущие дат. */
  stationOrder: string[]
  /** Станции без объявленных дат: на дороге их нет. */
  pending: SeasonStation[]
  phase: "before" | "during" | "after"
  months: RoadMonth[]
  events: RoadEvent[]
  /** Ближайшая станция или этап с точной датой, ещё не прошедшие. */
  next: { event: RoadEvent; days: number } | null
  /** Ближайшее дело: заявка или этап подготовки. */
  nextStep: { event: RoadEvent; days: number } | null
}

/**
 * Сколько дней обычной дороги держать между соседними станциями. Карточка станции шириной
 * в 150 условных пикселей занимает примерно 19 дней, поэтому близкие старты (5, 8 и 9 января)
 * раздвигаются: месяц с ними на дороге становится шире, а остальные даты сдвигаются вместе с ним.
 */
export const STATION_GAP_DAYS = 19

/** Раскладывает сезон по дороге: месяцы, станции, этапы, заявки и подготовка, точка «сегодня». */
export function computeSeasonRoad(season: CompetitionSeason, today: string): SeasonRoad {
  const start = dayNumber(season.startsOn) ?? 0
  const end = Math.max(start, dayNumber(season.endsOn) ?? start)
  const total = end - start + 1
  const now = dayNumber(today) ?? start

  const dated = season.stations.filter((station) => station.stages.length > 0)
  const pending = season.stations.filter((station) => station.stages.length === 0)
  const stations = [...dated].sort((a, b) => stationDay(a) - stationDay(b) || a.position - b.position)
  const stationOrder = [...stations, ...pending].map((station) => station.id)

  type Draft = Omit<RoadEvent, "at">
  const drafts: Draft[] = []
  stations.forEach((station, stationIndex) => {
    const short = station.short ?? station.title
    // Этап из нескольких дней прошёл, только когда прошёл его последний день.
    const push = (kind: RoadEventKind, key: string, label: string, iso: string, extra: Partial<Draft> = {}) =>
      drafts.push({
        key: `${station.id}:${key}`,
        kind,
        stationId: station.id,
        stationIndex,
        title: station.title,
        short,
        label,
        date: iso,
        dateText: formatDay(iso),
        place: "",
        note: "",
        international: false,
        approximate: false,
        past: (dayNumber(iso) ?? 0) < now,
        ...extra,
      })
    const stages = sortedStages(station)
    stages.forEach((stage, index) => {
      // Главная станция — последний этап (финал). Этап «до 15 февраля» стоит на дороге в день срока,
      // этап с датами — в первый день, этап с одним месяцем — в середине месяца.
      const approximate = stage.approximate === "month"
      const iso = approximate ? `${stage.endsOn.slice(0, 7)}-15` : stage.startsOn ?? stage.endsOn
      push(index === stages.length - 1 ? "station" : "stage", `stage-${index}`, stage.label, iso, {
        dateText: formatStageDates(stage),
        place: stage.place,
        note: stage.note ?? "",
        international: Boolean(stage.international),
        approximate,
        past: (dayNumber(stage.endsOn) ?? 0) < now,
      })
    })
    stages.forEach((stage, index) => {
      if (stage.applyBy) push("apply", `apply-${index}`, `Заявка: ${stage.label}`, stage.applyBy)
    })
    if (station.applyBy) push("apply", "apply", "Заявка", station.applyBy)
    station.prep.forEach((step, index) => push("prep", `prep-${index}`, step.title, step.dueOn))
  })
  drafts.sort((a, b) => a.date.localeCompare(b.date) || kindOrder(a.kind) - kindOrder(b.kind))

  // Раздвижка: станции и этапы стоят не ближе STATION_GAP_DAYS друг к другу,
  // всё остальное (месяцы, заявки, подготовка, «сегодня») сдвигается по тем же опорным точкам.
  const rel = (iso: string) => (dayNumber(iso) ?? start) - start
  const bigX = new Map<string, number>()
  const anchors: { day: number; x: number }[] = [{ day: 0, x: 0 }]
  let shift = 0
  let lastX = -Infinity
  for (const draft of drafts) {
    if (draft.kind !== "station" && draft.kind !== "stage") continue
    const day = Math.min(Math.max(rel(draft.date), 0), total - 1)
    let x = day + shift
    if (x < lastX + STATION_GAP_DAYS) {
      x = lastX + STATION_GAP_DAYS
      shift = x - day
    }
    bigX.set(draft.key, x)
    lastX = x
    const last = anchors[anchors.length - 1]
    if (last.day === day) last.x = Math.min(last.x, x)
    else anchors.push({ day, x })
  }
  anchors.push({ day: total, x: total + shift })
  const xOf = (day: number) => {
    if (day <= 0) return day
    for (let i = 1; i < anchors.length; i += 1) {
      const a = anchors[i - 1]
      const b = anchors[i]
      if (day <= b.day) return b.day === a.day ? b.x : a.x + ((day - a.day) * (b.x - a.x)) / (b.day - a.day)
    }
    return day + shift
  }
  const length = xOf(total)
  const clamp = (value: number) => Math.min(1, Math.max(0, value))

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
      share: (xOf(to - start + 1) - xOf(from - start)) / length,
      past: to < now,
      current: from <= now && now <= to,
    })
    month += 1
    if (month > 11) {
      month = 0
      year += 1
    }
  }

  const events: RoadEvent[] = drafts.map((draft) => ({
    ...draft,
    at: clamp(((bigX.get(draft.key) ?? xOf(rel(draft.date))) + 0.5) / length),
  }))

  const ahead = (kinds: RoadEventKind[]) => {
    const event = events.find((item) => kinds.includes(item.kind) && !item.past && !item.approximate)
    return event ? { event, days: (dayNumber(event.date) ?? now) - now } : null
  }

  return {
    season,
    today,
    todayAt: clamp((xOf(now - start) + 0.5) / length),
    length,
    stationOrder,
    pending,
    phase: now < start ? "before" : now > end ? "after" : "during",
    months,
    events,
    next: ahead(["station", "stage"]),
    nextStep: ahead(["apply", "prep"]),
  }
}

export interface AgendaItem {
  key: string
  stationId: string
  stationIndex: number
  /** Полное название соревнования. */
  title: string
  /** Короткое имя соревнования («Роботек»). */
  short: string
  /** Главная станция сезона соревнования (финал): значок-кубок, остальные — флажок. */
  main: boolean
  /** Название этапа: «Отбор, лига «Бірлік»», «Финал». */
  label: string
  /** «30–31 января», «до 15 февраля», «июнь, точная дата ожидается». */
  dateText: string
  place: string
  note: string
  international: boolean
  approximate: boolean
  past: boolean
  /** Крайний срок заявки на этот этап, если он есть. */
  apply: { date: string; text: string; past: boolean } | null
  /** Ближайший будущий этап с точной датой: список подсвечивает его. */
  upcoming: boolean
  /** Дней до начала этапа; для прошедших и «примерных» дат пусто. */
  days: number | null
}

/**
 * Список событий по датам для страницы дороги. Берёт те же `road.events`, что и дорога, ничего не хранит отдельно:
 * соревнования и этапы по порядку дат, заявка этапа — строкой внутри него. Заявка станции без своего этапа
 * (поле `applyBy` станции) уходит к её первому этапу.
 */
export function computeAgenda(road: SeasonRoad): AgendaItem[] {
  const applies = new Map(road.events.filter((event) => event.kind === "apply").map((event) => [event.key, event]))
  const nowDay = dayNumber(road.today) ?? 0
  const claimed = new Set<string>()
  // `road.events` уже идут по датам.
  return road.events
    .filter((event) => event.kind === "station" || event.kind === "stage")
    .map((event): AgendaItem => {
      const own = applies.get(event.key.replace(":stage-", ":apply-"))
      const first = !claimed.has(event.stationId)
      claimed.add(event.stationId)
      const applyEvent = own ?? (first ? applies.get(`${event.stationId}:apply`) : undefined)
      const startDay = dayNumber(event.date) ?? nowDay
      return {
        key: event.key,
        stationId: event.stationId,
        stationIndex: event.stationIndex,
        title: event.title,
        short: event.short,
        main: event.kind === "station",
        label: event.label,
        dateText: event.dateText,
        place: event.place,
        note: event.note,
        international: event.international,
        approximate: event.approximate,
        past: event.past,
        apply: applyEvent ? { date: applyEvent.date, text: formatDay(applyEvent.date), past: applyEvent.past } : null,
        upcoming: road.next?.event.key === event.key,
        days: event.past || event.approximate ? null : Math.max(0, startDay - nowDay),
      }
    })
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
 * Остальные станции — по сверенной таблице «Соревнования LEGO 2027»: у каждой в `source` записано, откуда даты.
 * Этапы, прошедшие до начала сезона или в декабре 2026, сюда не входят. Где организатор назвал только месяц,
 * у этапа стоит `approximate: "month"`; где дат 2027 нет совсем (FLL, WRO), станция ждёт дат в `pending`.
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
      short: "Роботек",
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
    {
      id: "atlantia-2027",
      position: 1,
      source: "Календарь соревнований AZ Group и SmartHub на 2026–2027",
      title: "Atlantia STEM Olympiads",
      short: "Atlantia",
      city: "Анталья, Барселона",
      applyBy: null,
      rulesUrl: null,
      rules: ["Категории для LEGO в календаре не названы, их нужно сверить с положением организатора."],
      stages: [
        { label: "Открытая международная олимпиада", startsOn: "2027-01-05", endsOn: "2027-01-09", place: "Анталья, Турция", international: true },
        { label: "Финал мира", startsOn: "2027-05-26", endsOn: "2027-05-30", place: "Барселона, Испания", international: true },
      ],
      prep: [],
    },
    {
      id: "smart-robot-games-2027",
      position: 2,
      source: "Календарь соревнований AZ Group и SmartHub на 2026–2027",
      title: "Smart Robot Games",
      city: "Астана",
      applyBy: null,
      rulesUrl: null,
      rules: ["Категории для LEGO в календаре не названы, их нужно сверить с положением организатора."],
      stages: [{ label: "Открытый городской турнир", startsOn: "2027-01-08", endsOn: "2027-01-08", place: "Астана" }],
      prep: [],
    },
    {
      id: "robocoach-cup-2027",
      position: 3,
      source: "Календарь соревнований AZ Group и SmartHub на 2026–2027",
      title: "RoboCoach Cup",
      city: "Астана",
      applyBy: null,
      rulesUrl: null,
      rules: ["Открытый чемпионат среди педагогов, ученики в нём не участвуют.", "Категории для LEGO в календаре не названы, их нужно сверить с положением организатора."],
      stages: [
        { label: "Чемпионат педагогов", startsOn: "2027-01-09", endsOn: "2027-01-09", place: "Астана", note: "Для педагогов, не для учеников." },
        { label: "Чемпионат педагогов", startsOn: "2027-05-27", endsOn: "2027-05-27", place: "Астана", note: "Для педагогов, не для учеников." },
      ],
      prep: [],
    },
    {
      id: "alem-tech-fest-2027",
      position: 4,
      source: "Сайт Alem Tech Fest и страница соревнований фонда USTEM",
      title: "Alem Tech Fest 2027",
      short: "Alem Tech Fest",
      city: "Астана",
      applyBy: null,
      rulesUrl: null,
      rules: [
        "Направление «All Robotics». На сайте названы FIRST и RoboCup, отдельные категории LEGO не перечислены.",
        "Участники от 4 до 25 лет и старше.",
        "Положения обещают опубликовать до закрытия регистрации, срок регистрации пока не указан.",
      ],
      stages: [
        {
          label: "Фестиваль",
          startsOn: "2027-02-18",
          endsOn: "2027-02-21",
          place: "Астана, Казахский национальный университет спорта",
          note: "Расписание по направлениям организаторы пришлют командам в начале февраля.",
        },
      ],
      prep: [],
    },
    {
      id: "fibonacci-2027",
      position: 5,
      source: "Календарь соревнований AZ Group и SmartHub на 2026–2027",
      title: "Fibonacci Robot Olympiad",
      short: "Fibonacci",
      city: "Астана, Анталья, Рим",
      applyBy: null,
      rulesUrl: null,
      rules: ["Категории для LEGO в календаре не названы, их нужно сверить с положением организатора."],
      stages: [
        { label: "Республиканский отбор", startsOn: "2027-02-27", endsOn: "2027-02-28", place: "Астана" },
        { label: "Fibonacci Eurasia, евразийский отбор", startsOn: "2027-04-21", endsOn: "2027-04-25", place: "Анталья, Турция", international: true },
        { label: "Финал мира", startsOn: "2027-11-01", endsOn: "2027-11-05", place: "Рим, Италия", international: true },
      ],
      prep: [],
    },
    {
      id: "astana-tech-cup-2027",
      position: 6,
      source: "Сайт Astana Tech Cup и календарь соревнований AZ Group и SmartHub на 2026–2027",
      title: "Astana Tech Cup 2027",
      short: "Astana Tech Cup",
      city: "Астана",
      applyBy: null,
      rulesUrl: null,
      rules: [
        "LEGO-категории для 6–18 лет, команда до 3 человек.",
        "LEGO Sumo: Junior и Senior, робот до 1 кг и не больше 15 × 15 × 32 см.",
        "LEGO Line Follower: Junior, Senior и Adult, только оригинальные детали LEGO.",
        "Leap: Junior до 12 лет, среди разрешённых наборов SPIKE Prime и EV3.",
        "Rugby Junior: контроллеры EV3, NXT или VEX IQ.",
      ],
      stages: [
        {
          label: "Республиканский чемпионат",
          startsOn: "2027-05-15",
          endsOn: "2027-05-16",
          place: "Астана, ЕНУ им. Гумилёва",
          applyBy: "2027-04-30",
        },
        {
          label: "Финал RobotChallenge",
          startsOn: "2027-08-01",
          endsOn: "2027-08-31",
          place: "Пекин, Китай",
          international: true,
          approximate: "month",
        },
      ],
      prep: [],
    },
    {
      id: "almaty-tech-cup-2027",
      position: 7,
      source: "Страница соревнований фонда USTEM и статья Digital Business от 30.06.2026",
      title: "Almaty Tech Cup 2027",
      short: "Almaty Tech Cup",
      city: "Алматы",
      applyBy: null,
      rulesUrl: null,
      rules: ["В 2026 на турнире был этап FIRST LEGO League. Дисциплины 2027 ещё не названы."],
      stages: [{ label: "Турнир", startsOn: "2027-06-01", endsOn: "2027-06-30", place: "Алматы", approximate: "month" }],
      prep: [],
    },
    {
      id: "fll-2027",
      position: 8,
      source: "Сайт FIRST Kazakhstan и страница «FIRST Robotics» РНПЦ «Дарын»",
      title: "FIRST LEGO League, сезон 2026–2027",
      short: "FIRST LEGO League",
      city: "Астана и регионы",
      applyBy: null,
      rulesUrl: null,
      rules: [
        "Игра сезона — BIOGLOW.",
        "FLL Discover: LEGO, 4–6 лет.",
        "FLL Explore: SPIKE Essential или WeDo 2.0, 6–10 лет.",
        "FLL Challenge: SPIKE или EV3, 10–16 лет.",
        "Этапы: тренировочный, региональный, окружной и Центральноазиатский чемпионат.",
      ],
      stages: [],
      pending: "Даты отборов ещё не объявлены. Регистрация на сезон открыта через USTEM Connect. В 2026 финал прошёл на Alem Tech Fest.",
      prep: [],
    },
    {
      id: "wro-2027",
      position: 9,
      source: "Сайт WRO Казахстан (НИШ) и новость НИШ от 18.06.2026",
      title: "WRO 2027, Всемирная олимпиада роботов",
      short: "WRO",
      city: "Алматы (в 2026)",
      applyBy: null,
      rulesUrl: null,
      rules: [
        "Категории: RoboMission на SPIKE или EV3 и Future Innovators.",
        "Возраст по правилам 2026: Elementary до 12 лет, Junior 11–15, Senior 14–19. Правила 2027 обычно выходят в январе.",
      ],
      stages: [],
      pending: "Тема и даты 2027 ещё не объявлены. Для ориентира, в 2026 заявки принимали до 3 апреля, региональные этапы шли весной, республиканский этап прошёл 18–19 июня в Алматы.",
      prep: [],
    },
  ],
}

/** Все сезоны по порядку. Станции внутри сезона дорога сама раскладывает по датам. */
export const SEASONS: readonly CompetitionSeason[] = [SEASON_2027]
