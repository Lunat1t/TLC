import { mapRpcProgress, mapRpcSavedRanks } from "./roadmap-client.ts"
import type { RoadmapCardProgress, RoadmapKitId } from "./roadmap.ts"
import type { ClassRpcClient } from "./class-session.ts"

export interface StudentRecord {
  progress: Record<string, RoadmapCardProgress>
  savedRanks: Record<RoadmapKitId, number>
}

export async function loadStudentRecord(client: ClassRpcClient, studentId: string): Promise<StudentRecord> {
  const { data, error } = await client.rpc("tlc_roadmap_student_progress", { p_student_id: studentId })
  if (error) throw error
  const obj = (data && typeof data === "object" ? data : {}) as Record<string, unknown>
  return { progress: mapRpcProgress(obj.progress), savedRanks: mapRpcSavedRanks(obj.saved_ranks) }
}

/**
 * Прогресс всех учеников списка. Запросы идут небольшими пачками, чтобы не открыть десятки соединений разом.
 * Ученик с ошибкой получает null: остальные всё равно показываются, а он не выглядит как «Железо без очков».
 */
export async function loadStudentRecords(
  client: ClassRpcClient,
  studentIds: readonly string[],
  batch = 6
): Promise<Record<string, StudentRecord | null>> {
  const result: Record<string, StudentRecord | null> = {}
  for (let start = 0; start < studentIds.length; start += batch) {
    await Promise.all(
      studentIds.slice(start, start + batch).map(async (id) => {
        result[id] = await loadStudentRecord(client, id).catch(() => null)
      })
    )
  }
  return result
}
