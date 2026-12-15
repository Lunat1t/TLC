import {
  parseMissionPool,
  parseMissionRun,
  parseMissionState,
  parseTeacherMissionRuns,
  parseTeacherMissions,
  type MissionMarks,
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

export async function loadMissionPool(given?: MissionRpcClient): Promise<string[]> {
  return parseMissionPool(await call("tlc_mission_pool", undefined, given))
}

/** База выбирает миссию случайно и сразу выдаёт её ученику. */
export async function spinMission(given?: MissionRpcClient): Promise<MissionRun> {
  const run = parseMissionRun(await call("tlc_mission_spin", undefined, given))
  if (!run) throw new Error("bad mission")
  return run
}

export async function submitMission(given?: MissionRpcClient): Promise<void> {
  await call("tlc_mission_submit", undefined, given)
}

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
