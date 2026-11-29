import assert from "node:assert/strict"
import test from "node:test"
import { loadStudentRecords } from "../src/lib/teacher-students.ts"

test("loadStudentRecords: пачками, ошибка одного ученика не скрывает остальных", async () => {
  let active = 0
  let peak = 0
  const client = {
    async rpc(_name: string, args?: Record<string, unknown>) {
      active += 1
      peak = Math.max(peak, active)
      await new Promise((resolve) => setTimeout(resolve, 1))
      active -= 1
      if (args?.p_student_id === "s3") return { data: null, error: { message: "нет доступа" } }
      return {
        data: { progress: { c1: { mechanicsDone: true } }, saved_ranks: { spike: 2 } },
        error: null,
      }
    },
  }
  const ids = Array.from({ length: 15 }, (_, i) => `s${i}`)
  const records = await loadStudentRecords(client, ids, 4)
  assert.equal(Object.keys(records).length, 15)
  assert.equal(peak, 4)
  assert.equal(records.s3, null)
  assert.equal(records.s0?.savedRanks.spike, 2)
  assert.equal(records.s14?.progress.c1.mechanicsDone, true)
})
