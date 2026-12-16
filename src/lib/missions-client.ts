import {
  parseMissionCards,
  parseMissionPrograms,
  parseMissionRun,
  parseMissionState,
  parseTeacherMissionRuns,
  parseTeacherMissions,
  type MissionCard,
  type MissionMarks,
  type MissionProgram,
  type MissionRun,
  type MissionState,
  type TeacherMission,
  type TeacherMissionRun,
} from "./missions.ts"

/** Клиент с одним методом rpc: так вызовы можно проверить в тестах без Supabase. */
export interface MissionRpcClient {
  rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>
}

async function call(fn: string, args?: Record<string, unknown>, given?: MissionRpcClient): Promise<unknown> {
  // Браузерный клиент подключается только когда он нужен: тесты передают свой и не тянут Supabase.
  const client = given ?? ((await import("@/utils/supabase/client")).createClient() as unknown as MissionRpcClient)
  const { data, error } = await client.rpc(fn, args)
  if (error) throw error
  return data
}

export async function loadMissionState(given?: MissionRpcClient): Promise<MissionState> {
  return parseMissionState(await call("tlc_mission_current", undefined, given))
}

/** Три карты выбирает база; повторный вызов до выбора возвращает те же карты. */
export async function drawMissions(given?: MissionRpcClient): Promise<MissionCard[]> {
  const cards = parseMissionCards(await call("tlc_mission_draw", undefined, given))
  if (!cards || cards.length === 0) throw new Error("no missions")
  return cards
}

/** Выбрать карту по номеру в раздаче (с нуля). */
export async function pickMission(index: number, given?: MissionRpcClient): Promise<MissionRun> {
  const run = parseMissionRun(await call("tlc_mission_pick", { p_index: index }, given))
  if (!run) throw new Error("bad mission")
  return run
}

export async function loadMissionPrograms(given?: MissionRpcClient): Promise<MissionProgram[]> {
  return parseMissionPrograms(await call("tlc_mission_programs", undefined, given))
}

export async function submitMission(draft: { projectId: string | null; note: string }, given?: MissionRpcClient): Promise<void> {
  await call("tlc_mission_submit", { p_project: draft.projectId, p_note: draft.note.trim() }, given)
}

/** Сменить миссию: раз в день, потом карты тянутся заново. */
export async function cancelMission(given?: MissionRpcClient): Promise<void> {
  await call("tlc_mission_cancel", undefined, given)
}

export async function loadTeacherMissions(given?: MissionRpcClient): Promise<TeacherMission[]> {
  return parseTeacherMissions(await call("tlc_teacher_missions", undefined, given))
}

export async function saveTeacherMission(
  mission: { id: string | null; title: string; brief: string; isOpen: boolean },
  given?: MissionRpcClient
): Promise<string> {
  const data = await call(
    "tlc_teacher_mission_save",
    { p_mission: mission.id, p_title: mission.title, p_brief: mission.brief, p_is_open: mission.isOpen },
    given
  )
  return String(data)
}

export async function deleteTeacherMission(id: string, given?: MissionRpcClient): Promise<void> {
  await call("tlc_teacher_mission_delete", { p_mission: id }, given)
}

export async function loadTeacherMissionRuns(given?: MissionRpcClient): Promise<TeacherMissionRun[]> {
  return parseTeacherMissionRuns(await call("tlc_teacher_mission_runs", undefined, given))
}

export async function gradeMission(runId: string, marks: MissionMarks, given?: MissionRpcClient): Promise<number> {
  const data = await call(
    "tlc_teacher_mission_grade",
    { p_run: runId, p_mechanics: marks.mechanics, p_logic: marks.logic, p_creativity: marks.creativity },
    given
  )
  return Number(data) || 0
}
