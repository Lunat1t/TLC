/**
 * Присутствие учеников: кто сейчас в аккаунте и что собирает. Ученик раз в полминуты подаёт сигнал,
 * читалка инструкции добавляет выбранного робота и страницу, учитель видит онлайн-учеников и ставит зачёт только им.
 * Функции разбора чистые, клиент базы передаётся снаружи, поэтому всё проверяется без сети.
 */

export type ClassSkill = "mechanics" | "logic" | "creativity"

/** Ученик без сигнала дольше этого времени считается оффлайн; то же окно в базе (90 секунд). */
export const PRESENCE_ONLINE_MS = 90_000
/** Как часто ученик подаёт сигнал и как часто учитель обновляет список. */
export const PRESENCE_PING_MS = 30_000
export const PRESENCE_POLL_MS = 10_000

/** Минимальный клиент базы: нужен только `rpc`. */
export interface ClassRpcClient {
  rpc(name: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>
}

/** Ученик преподавателя; ход сборки заполнен, только пока ученик онлайн. */
export interface OnlineStudent {
  studentId: string
  nickname: string
  groupId: string | null
  groupName: string | null
  online: boolean
  instructionId: string | null
  title: string | null
  kit: string | null
  page: number | null
  pages: number | null
  built: boolean
}

const text = (value: unknown) => (typeof value === "string" ? value : null)

export function parseOnlineStudents(raw: unknown): OnlineStudent[] {
  const result: OnlineStudent[] = []
  for (const item of Array.isArray(raw) ? raw : []) {
    if (!item || typeof item !== "object") continue
    const s = item as Record<string, unknown>
    if (typeof s.student_id !== "string") continue
    const online = s.online === true
    result.push({
      studentId: s.student_id,
      nickname: text(s.nickname) ?? "Ученик",
      groupId: text(s.group_id),
      groupName: text(s.group_name),
      online,
      instructionId: online ? text(s.instruction_id) : null,
      title: online ? text(s.title) : null,
      kit: online ? text(s.kit) : null,
      page: online && typeof s.page === "number" ? s.page : null,
      pages: online && typeof s.pages === "number" ? s.pages : null,
      built: online && typeof s.built_at === "string",
    })
  }
  return result
}

/** Доля пройденных страниц инструкции, 0–100. */
export function pageProgress(p: Pick<OnlineStudent, "page" | "pages">): number {
  if (!p.page || !p.pages || p.pages <= 0) return 0
  return Math.max(0, Math.min(100, Math.round((p.page / p.pages) * 100)))
}

/** Короткая подпись хода сборки для строки ученика. */
export function studentStatus(s: OnlineStudent): "offline" | "idle" | "building" | "built" {
  if (!s.online) return "offline"
  if (s.built) return "built"
  return s.instructionId ? "building" : "idle"
}

/** Функции присутствия ещё нет в базе (миграция не выкачена): интерфейс онлайна просто не показываем. */
export function isMissingPresenceMigration(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  return error.code === "PGRST202" || error.code === "42883" || /could not find the function|does not exist/i.test(error.message ?? "")
}

export async function loadOnlineStudents(client: ClassRpcClient): Promise<OnlineStudent[]> {
  const { data, error } = await client.rpc("tlc_students_online")
  if (error) throw error
  return parseOnlineStudents(data)
}

/** Ученик в сети. Если ученик не из школы или функции нет в базе, молча ничего не происходит. */
export async function pingPresence(client: ClassRpcClient): Promise<void> {
  await client.rpc("tlc_presence_ping")
}

/** Выбранный робот и страница инструкции: учитель видит ход сборки. */
export async function reportActivity(client: ClassRpcClient, instructionId: string, page: number, pages: number): Promise<void> {
  const { error } = await client.rpc("tlc_presence_ping", { p_instruction_id: instructionId, p_page: page, p_pages: pages })
  if (error) throw error
}

export async function markBuilt(client: ClassRpcClient): Promise<void> {
  const { error } = await client.rpc("tlc_presence_mark_built")
  if (error) throw error
}

/** Зачёт: очки берутся с карточки роадмапа, долей нет. База принимает его, только если ученик онлайн. */
export async function setSkill(client: ClassRpcClient, studentId: string, cardId: string, skill: ClassSkill, done: boolean) {
  const { error } = await client.rpc("tlc_roadmap_set_student_skill", { p_student_id: studentId, p_card_id: cardId, p_skill: skill, p_done: done })
  if (error) throw error
}

/** Ученик ушёл в оффлайн, пока учитель ставил зачёт: база отказывает с кодом 55000. */
export function isStudentOffline(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && (error as { code?: string }).code === "55000")
}
