/**
 * Режим «Миссии»: ученик крутит колесо, ему выпадает миссия, он собирает робота и программу на её тему,
 * а учитель ставит три оценки. Разбор ответов базы, шкала оценок и расчёт поворота колеса.
 * Те же числа заданы в миграции `20261214100000_missions.sql`.
 */
export const MISSION_SKILLS = [
  { id: "mechanics", label: "Механика", max: 5 },
  { id: "logic", label: "Логика", max: 5 },
  // Творчество весит вдвое больше других навыков: в миссиях главное придумать своё.
  { id: "creativity", label: "Творчество", max: 10 },
] as const

export type MissionSkillId = (typeof MISSION_SKILLS)[number]["id"]
export type MissionMarks = Record<MissionSkillId, number>

export const MISSION_TITLE_MAX = 80
export const MISSION_BRIEF_MAX = 400
export const MISSION_MAX_POINTS = MISSION_SKILLS.reduce((sum, skill) => sum + skill.max, 0)

export type MissionStatus = "active" | "submitted" | "graded"

export interface MissionRun {
  id: string
  title: string
  brief: string
  status: MissionStatus
  marks: MissionMarks | null
  points: number | null
}

export interface MissionState {
  current: MissionRun | null
  history: MissionRun[]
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
  }
}

export function parseMissionState(raw: unknown): MissionState {
  const row = record(raw)
  const history = Array.isArray(row.history) ? row.history : []
  return {
    current: parseMissionRun(row.current),
    history: history.map(parseMissionRun).filter((run): run is MissionRun => run !== null),
  }
}

export function parseMissionPool(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((item) => record(item).title)
    .filter((title): title is string => typeof title === "string" && title.trim() !== "")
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

export function emptyMarks(): MissionMarks {
  return { mechanics: 0, logic: 0, creativity: 0 }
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

/**
 * Угол колеса в градусах, при котором под указателем (сверху) оказывается середина сектора `index`.
 * `turns` полных оборотов добавляют вращение; сектор 0 начинается от указателя по часовой стрелке.
 */
export function wheelAngleFor(index: number, count: number, turns = 5): number {
  if (count <= 0) return 0
  const slice = 360 / count
  const safe = Math.min(count - 1, Math.max(0, index))
  return turns * 360 + (360 - (safe * slice + slice / 2))
}

/** Какой сектор колеса сейчас под указателем: нужна, чтобы колесо подсвечивало выпавший. */
export function sectorAtAngle(angle: number, count: number): number {
  if (count <= 0) return 0
  const slice = 360 / count
  const normalized = ((360 - (angle % 360)) + 360) % 360
  return Math.min(count - 1, Math.floor(normalized / slice))
}

export function missionErrorText(error: unknown): string {
  const raw = error && typeof error === "object" ? error : {}
  const code = String((raw as { code?: unknown }).code ?? "")
  const message = String((raw as { message?: unknown }).message ?? "").toLowerCase()
  if (code === "55000" || message.includes("mission in progress")) return "У тебя уже есть миссия. Закончи её, и колесо снова откроется."
  if (message.includes("no missions")) return "Пока нет ни одной миссии. Попроси учителя добавить их."
  if (message.includes("mission not submitted")) return "Ученик ещё не сдал эту миссию."
  if (message.includes("mission not found") || message.includes("no active mission")) return "Миссия не найдена. Обновите страницу."
  if (message.includes("subscription_required") || message.includes("access denied")) return "Миссии открываются по подписке школы."
  if (code === "42P01" || code === "42883" || code === "PGRST202") return "Миссии ещё не подключены на сервере."
  return "Не получилось. Попробуйте ещё раз."
}
