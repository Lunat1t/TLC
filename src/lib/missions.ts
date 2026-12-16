/**
 * Режим «Миссии»: ученик тянет три карты-миссии, выбирает одну, собирает робота и программу на её тему
 * и сдаёт учителю вместе с программой. Учитель ставит три оценки. Разбор ответов базы и шкала оценок.
 * Те же числа заданы в миграциях `20261214100000_missions.sql` и `20261216100000_mission_cards.sql`.
 */
export const MISSION_SKILLS = [
  { id: "mechanics", label: "Механика", max: 5, hint: "Робот крепкий и справляется с задачей" },
  { id: "logic", label: "Логика", max: 5, hint: "Программа работает без ошибок" },
  // Творчество весит вдвое больше других навыков: в миссиях главное придумать своё.
  { id: "creativity", label: "Творчество", max: 10, hint: "Своя идея, которой нет в инструкциях" },
] as const

export type MissionSkillId = (typeof MISSION_SKILLS)[number]["id"]
export type MissionMarks = Record<MissionSkillId, number>

export const MISSION_TITLE_MAX = 80
export const MISSION_BRIEF_MAX = 400
export const MISSION_NOTE_MAX = 200
export const MISSION_MAX_POINTS = MISSION_SKILLS.reduce((sum, skill) => sum + skill.max, 0)

export type MissionStatus = "active" | "submitted" | "graded"

/** Программа, приложенная к сдаче: база копирует название, набор и число блоков. */
export interface MissionProgramInfo {
  name: string
  hub: string
  blocks: number
}

export interface MissionRun {
  id: string
  title: string
  brief: string
  status: MissionStatus
  marks: MissionMarks | null
  points: number | null
  program: MissionProgramInfo | null
  note: string
}

/** Карта-миссия из раздачи: ученик выбирает одну из трёх. */
export interface MissionCard {
  title: string
  brief: string
}

export interface MissionState {
  current: MissionRun | null
  /** Вытянутые, но ещё не выбранные карты. */
  offer: MissionCard[] | null
  /** Сменить взятую миссию можно раз в день. */
  canSwap: boolean
  history: MissionRun[]
}

/** Программа ученика в списке «Приложить программу». */
export interface MissionProgram {
  id: string
  name: string
  hub: string
}

export interface TeacherMission {
  id: string
  title: string
  brief: string
  isOpen: boolean
}

export interface TeacherMissionRun extends MissionRun {
  studentId: string
  nickname: string
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {}
}

function mark(value: unknown, max: number): number {
  const n = Number(value)
  return Number.isFinite(n) ? Math.min(max, Math.max(0, Math.trunc(n))) : 0
}

function status(value: unknown): MissionStatus | null {
  return value === "active" || value === "submitted" || value === "graded" ? value : null
}

function program(row: Record<string, unknown>): MissionProgramInfo | null {
  if (typeof row.project_name !== "string" || !row.project_name.trim()) return null
  const blocks = Number(row.project_blocks)
  return {
    name: row.project_name,
    hub: typeof row.project_hub === "string" ? row.project_hub : "",
    blocks: Number.isFinite(blocks) && blocks > 0 ? Math.trunc(blocks) : 0,
  }
}

export function parseMissionRun(raw: unknown): MissionRun | null {
  const row = record(raw)
  const state = status(row.status)
  if (typeof row.id !== "string" || typeof row.title !== "string" || !state) return null
  const graded = state === "graded"
  return {
    id: row.id,
    title: row.title,
    brief: typeof row.brief === "string" ? row.brief : "",
    status: state,
    marks: graded
      ? { mechanics: mark(row.mechanics, 5), logic: mark(row.logic, 5), creativity: mark(row.creativity, 10) }
      : null,
    points: graded ? mark(row.points, MISSION_MAX_POINTS) : null,
    program: program(row),
    note: typeof row.note === "string" ? row.note : "",
  }
}

/** Карты раздачи. Сломанная карта заменяется пустой, а не выбрасывается: номер карты знает база. */
export function parseMissionCards(raw: unknown): MissionCard[] | null {
  if (!Array.isArray(raw)) return null
  return raw.map((item) => {
    const row = record(item)
    return { title: typeof row.title === "string" ? row.title : "", brief: typeof row.brief === "string" ? row.brief : "" }
  })
}

export function parseMissionState(raw: unknown): MissionState {
  const row = record(raw)
  const history = Array.isArray(row.history) ? row.history : []
  const current = parseMissionRun(row.current)
  const offer = current ? null : parseMissionCards(row.offer)
  return {
    current,
    offer: offer && offer.length > 0 ? offer : null,
    canSwap: row.can_swap !== false,
    history: history.map(parseMissionRun).filter((run): run is MissionRun => run !== null),
  }
}

export function parseMissionPrograms(raw: unknown): MissionProgram[] {
  if (!Array.isArray(raw)) return []
  const result: MissionProgram[] = []
  for (const item of raw) {
    const row = record(item)
    if (typeof row.id !== "string" || typeof row.name !== "string" || !row.name.trim()) continue
    result.push({ id: row.id, name: row.name, hub: typeof row.hub === "string" ? row.hub : "" })
  }
  return result
}

/** Подпись набора для карточки программы. */
export function hubLabel(hub: string): string {
  if (hub === "spike") return "SPIKE Prime"
  if (hub === "ev3") return "EV3"
  return ""
}

/**
 * Текущий шаг в полоске «Выбери миссию → Собери → Сдай → Оценка» (номер с нуля): без миссии — выбор,
 * в работе — сборка, сдана — ждёт оценки (шаг «Сдай» уже пройден), оценена — пройдены все.
 */
export function missionStep(run: MissionRun | null): number {
  if (!run) return 0
  if (run.status === "active") return 1
  if (run.status === "submitted") return 3
  return 4
}

/** Сдать можно с программой, с парой слов о роботе или с тем и другим. */
export function validateMissionSubmission(draft: { projectId: string | null; note: string }): string | null {
  const note = draft.note.trim()
  if (note.length > MISSION_NOTE_MAX) return `Не длиннее ${MISSION_NOTE_MAX} знаков.`
  if (!draft.projectId && !note) return "Выбери программу или напиши, что умеет робот."
  return null
}

export function parseTeacherMissions(raw: unknown): TeacherMission[] {
  if (!Array.isArray(raw)) return []
  const result: TeacherMission[] = []
  for (const item of raw) {
    const row = record(item)
    if (typeof row.id !== "string" || typeof row.title !== "string") continue
    result.push({ id: row.id, title: row.title, brief: typeof row.brief === "string" ? row.brief : "", isOpen: row.is_open !== false })
  }
  return result
}

export function parseTeacherMissionRuns(raw: unknown): TeacherMissionRun[] {
  if (!Array.isArray(raw)) return []
  const result: TeacherMissionRun[] = []
  for (const item of raw) {
    const run = parseMissionRun(item)
    const row = record(item)
    if (!run || typeof row.student_id !== "string") continue
    result.push({ ...run, studentId: row.student_id, nickname: typeof row.nickname === "string" ? row.nickname : "Ученик" })
  }
  return result
}

export function markTotal(marks: MissionMarks): number {
  return marks.mechanics + marks.logic + marks.creativity
}

/** Миссии, которые ждут оценки, идут первыми. */
export function submittedCount(runs: readonly TeacherMissionRun[]): number {
  return runs.filter((run) => run.status === "submitted").length
}

export function validateMissionDraft(draft: { title: string; brief: string }): string | null {
  const title = draft.title.trim()
  if (!title) return "Напишите название миссии."
  if (title.length > MISSION_TITLE_MAX) return `Название не длиннее ${MISSION_TITLE_MAX} знаков.`
  if (draft.brief.trim().length > MISSION_BRIEF_MAX) return `Описание не длиннее ${MISSION_BRIEF_MAX} знаков.`
  return null
}

export function missionErrorText(error: unknown): string {
  const raw = error && typeof error === "object" ? error : {}
  const code = String((raw as { code?: unknown }).code ?? "")
  const message = String((raw as { message?: unknown }).message ?? "").toLowerCase()
  if (message.includes("mission swap used")) return "Сменить миссию можно раз в день. Попробуй завтра."
  if (code === "55000" || message.includes("mission in progress")) return "У тебя уже есть миссия. Закончи её, и откроются новые карты."
  if (message.includes("empty submission")) return "Выбери программу или напиши, что умеет робот."
  if (message.includes("program not found")) return "Программа не найдена. Выбери другую."
  if (message.includes("no offer") || message.includes("bad card")) return "Карты обновились. Вытяни их ещё раз."
  if (message.includes("note too long")) return `Не длиннее ${MISSION_NOTE_MAX} знаков.`
  if (message.includes("no missions")) return "Пока нет ни одной миссии. Попроси учителя добавить их."
  if (message.includes("mission not submitted")) return "Ученик ещё не сдал эту миссию."
  if (message.includes("mission not found") || message.includes("no active mission")) return "Миссия не найдена. Обновите страницу."
  if (message.includes("subscription_required") || message.includes("access denied")) return "Миссии открываются по подписке школы."
  if (code === "42P01" || code === "42883" || code === "PGRST202") return "Миссии ещё не подключены на сервере."
  return "Не получилось. Попробуйте ещё раз."
}
