/**
 * Урок в классе: данные и вызовы базы. Преподаватель начинает урок, ученики входят, выбирают робота по рангу,
 * отправляют страницу инструкции и отмечают «Собрал»; очки ставит только преподаватель.
 * Функции разбора чистые, клиент базы передаётся снаружи, поэтому всё проверяется без сети.
 */

export type ClassSkill = "mechanics" | "logic" | "creativity"
export const CLASS_SKILLS: readonly ClassSkill[] = ["mechanics", "logic", "creativity"]

export type ClassTileStatus = "invited" | "waiting" | "building" | "built" | "offline"

export interface ClassParticipant {
  studentId: string
  nickname: string
  /** Приглашён на урок и уже вошёл; пока не вошёл, остальные поля пустые. */
  joined: boolean
  lastSeenAt: string
  instructionId: string | null
  title: string | null
  kit: string | null
  page: number | null
  pages: number | null
  built: boolean
  /** Карточка роадмапа для оценки; `null`, если робота на карте нет и очков за него нет. */
  cardId: string | null
  points: Record<ClassSkill, number>
  done: ClassSkill[]
}

export interface ClassBoard {
  sessionId: string
  status: "active" | "ended"
  participants: ClassParticipant[]
}

export interface StudentClass {
  sessionId: string
  teacherName: string
  joined: boolean
}

/** Если ученик не присылал сигнал дольше этого времени, на сетке учителя он «нет связи». */
export const CLASS_OFFLINE_MS = 60_000

/** Минимальный клиент базы: нужен только `rpc`. */
export interface ClassRpcClient {
  rpc(name: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>
}

const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0)
const text = (value: unknown) => (typeof value === "string" ? value : null)

export function parseBoard(raw: unknown): ClassBoard | null {
  if (!raw || typeof raw !== "object") return null
  const r = raw as Record<string, unknown>
  if (typeof r.session_id !== "string") return null
  const participants: ClassParticipant[] = []
  for (const item of Array.isArray(r.participants) ? r.participants : []) {
    if (!item || typeof item !== "object") continue
    const p = item as Record<string, unknown>
    if (typeof p.student_id !== "string") continue
    participants.push({
      studentId: p.student_id,
      nickname: text(p.nickname) ?? "Ученик",
      joined: p.joined === true,
      lastSeenAt: text(p.last_seen_at) ?? "",
      instructionId: text(p.instruction_id),
      title: text(p.title),
      kit: text(p.kit),
      page: typeof p.page === "number" ? p.page : null,
      pages: typeof p.pages === "number" ? p.pages : null,
      built: typeof p.built_at === "string",
      cardId: text(p.card_id),
      points: { mechanics: num(p.mechanics_points), logic: num(p.logic_points), creativity: num(p.creativity_points) },
      done: (Array.isArray(p.done) ? p.done : []).filter((skill): skill is ClassSkill => CLASS_SKILLS.includes(skill as ClassSkill)),
    })
  }
  return { sessionId: r.session_id, status: r.status === "ended" ? "ended" : "active", participants }
}

export function parseStudentClass(raw: unknown): StudentClass | null {
  if (!raw || typeof raw !== "object") return null
  const r = raw as Record<string, unknown>
  if (typeof r.session_id !== "string") return null
  return { sessionId: r.session_id, teacherName: text(r.teacher_name) ?? "Преподаватель", joined: r.joined === true }
}

export function tileStatus(p: ClassParticipant, now: number): ClassTileStatus {
  if (!p.joined) return "invited"
  if (p.built) return "built"
  const seen = Date.parse(p.lastSeenAt)
  if (Number.isFinite(seen) && now - seen > CLASS_OFFLINE_MS) return "offline"
  return p.instructionId ? "building" : "waiting"
}

/** Доля пройденных страниц инструкции, 0–100. */
export function pageProgress(p: Pick<ClassParticipant, "page" | "pages">): number {
  if (!p.page || !p.pages || p.pages <= 0) return 0
  return Math.max(0, Math.min(100, Math.round((p.page / p.pages) * 100)))
}

/** Функция базы ещё не применена (миграция не выкатана): интерфейс уроков просто не показываем. */
export function isMissingClassMigration(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  return error.code === "PGRST202" || error.code === "42883" || /could not find the function|does not exist/i.test(error.message ?? "")
}

export async function loadBoard(client: ClassRpcClient, sessionId: string) {
  const { data, error } = await client.rpc("tlc_class_board", { p_session_id: sessionId })
  if (error) throw error
  return parseBoard(data)
}

export async function currentClassId(client: ClassRpcClient): Promise<string | null> {
  const { data, error } = await client.rpc("tlc_class_current")
  if (error) throw error
  return data && typeof data === "object" && typeof (data as { session_id?: unknown }).session_id === "string" ? (data as { session_id: string }).session_id : null
}

/** Ученик, которого преподаватель может позвать на урок. */
export interface TeachableStudent {
  studentId: string
  nickname: string
  groupId: string | null
  groupName: string | null
}

export function parseStudents(raw: unknown): TeachableStudent[] {
  const result: TeachableStudent[] = []
  for (const item of Array.isArray(raw) ? raw : []) {
    if (!item || typeof item !== "object") continue
    const s = item as Record<string, unknown>
    if (typeof s.student_id !== "string") continue
    result.push({ studentId: s.student_id, nickname: text(s.nickname) ?? "Ученик", groupId: text(s.group_id), groupName: text(s.group_name) })
  }
  return result
}

export async function loadStudents(client: ClassRpcClient): Promise<TeachableStudent[]> {
  const { data, error } = await client.rpc("tlc_class_students")
  if (error) throw error
  return parseStudents(data)
}

/** Событие вкладки: урок начат или завершён, кнопка урока в рамке должна обновиться. */
export const CLASS_CHANGED_EVENT = "tlc:class-changed"

function announceClassChange() {
  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") window.dispatchEvent(new Event(CLASS_CHANGED_EVENT))
}

/** Начать урок для выбранных учеников: у них загорится кнопка входа. Прежний урок преподавателя закрывается. */
export async function startClassFor(client: ClassRpcClient, studentIds: string[]): Promise<string> {
  const { data, error } = await client.rpc("tlc_class_start_for", { p_student_ids: studentIds })
  if (error) throw error
  const id = (data as { session_id?: unknown } | null)?.session_id
  if (typeof id !== "string") throw new Error("Не удалось начать урок.")
  announceClassChange()
  return id
}

export async function endClass(client: ClassRpcClient, sessionId: string) {
  const { error } = await client.rpc("tlc_class_end", { p_session_id: sessionId })
  if (error) throw error
  announceClassChange()
}

/** Оценка: тот же механизм, что на странице «Ученики». Очки берутся с карточки роадмапа, долей нет. */
export async function setSkill(client: ClassRpcClient, studentId: string, cardId: string, skill: ClassSkill, done: boolean) {
  const { error } = await client.rpc("tlc_roadmap_set_student_skill", { p_student_id: studentId, p_card_id: cardId, p_skill: skill, p_done: done })
  if (error) throw error
}

export async function activeClassForStudent(client: ClassRpcClient): Promise<StudentClass | null> {
  const { data, error } = await client.rpc("tlc_class_active_for_student")
  if (error) throw error
  return parseStudentClass(data)
}

export const joinClass = async (client: ClassRpcClient, sessionId: string) => {
  const { error } = await client.rpc("tlc_class_join", { p_session_id: sessionId })
  if (error) throw error
}

export const pickRobot = async (client: ClassRpcClient, sessionId: string, instructionId: string) => {
  const { error } = await client.rpc("tlc_class_pick_robot", { p_session_id: sessionId, p_instruction_id: instructionId })
  if (error) throw error
}

export const reportPage = async (client: ClassRpcClient, sessionId: string, page: number, pages: number) => {
  const { error } = await client.rpc("tlc_class_report", { p_session_id: sessionId, p_page: page, p_pages: pages })
  if (error) throw error
}

export const markBuilt = async (client: ClassRpcClient, sessionId: string) => {
  const { error } = await client.rpc("tlc_class_mark_built", { p_session_id: sessionId })
  if (error) throw error
}
