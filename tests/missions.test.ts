import assert from 'node:assert/strict'
import test from 'node:test'
import {
  MISSION_MAX_POINTS,
  MISSION_SKILLS,
  markTotal,
  missionErrorText,
  parseMissionPool,
  parseMissionState,
  parseTeacherMissionRuns,
  parseTeacherMissions,
  sectorAtAngle,
  submittedCount,
  validateMissionDraft,
  wheelAngleFor,
} from '../src/lib/missions.ts'
import { gradeMission, loadMissionState, spinMission, type MissionRpcClient } from '../src/lib/missions-client.ts'

test('creativity is worth twice as much as mechanics or logic', () => {
  const max = Object.fromEntries(MISSION_SKILLS.map((s) => [s.id, s.max]))
  assert.deepEqual(max, { mechanics: 5, logic: 5, creativity: 10 })
  assert.equal(MISSION_MAX_POINTS, 20)
})

test('the wheel stops with the middle of the picked sector under the pointer', () => {
  for (const count of [1, 2, 5, 12, 30]) {
    for (let index = 0; index < count; index++) {
      assert.equal(sectorAtAngle(wheelAngleFor(index, count), count), index, `${index} of ${count}`)
    }
  }
  assert.ok(wheelAngleFor(0, 4, 3) > wheelAngleFor(0, 4, 1), 'more turns means a longer spin')
  assert.equal(wheelAngleFor(0, 0), 0)
})

test('state parsing keeps graded marks only and drops broken rows', () => {
  const state = parseMissionState({
    current: { id: 'r1', title: 'Робот-сторож', brief: 'Охраняй', status: 'active', mechanics: 4 },
    history: [
      { id: 'r0', title: 'Робот-танцор', brief: '', status: 'graded', mechanics: 9, logic: 3, creativity: 10, points: 22 },
      { id: 'bad', title: 'x', status: 'unknown' },
    ],
  })
  assert.equal(state.current?.marks, null)
  assert.equal(state.history.length, 1)
  // Оценки не выходят за шкалу, даже если база вернёт лишнее.
  assert.deepEqual(state.history[0].marks, { mechanics: 5, logic: 3, creativity: 10 })
  assert.equal(state.history[0].points, 20)
  assert.deepEqual(parseMissionState(null), { current: null, history: [] })
})

test('pool, teacher missions and runs are parsed defensively', () => {
  assert.deepEqual(parseMissionPool([{ title: 'А' }, { title: ' ' }, { nope: 1 }, null]), ['А'])
  assert.deepEqual(parseMissionPool('x'), [])
  assert.deepEqual(parseTeacherMissions([{ id: 'm', title: 'Т', brief: 'Б', is_open: false }, { id: 5 }]), [{ id: 'm', title: 'Т', brief: 'Б', isOpen: false }])
  const runs = parseTeacherMissionRuns([
    { id: 'a', student_id: 's1', nickname: 'Аня', title: 'Т', status: 'submitted' },
    { id: 'b', student_id: 's2', nickname: 'Боря', title: 'Т', status: 'active' },
    { id: 'c', title: 'без ученика', status: 'active' },
  ])
  assert.equal(runs.length, 2)
  assert.equal(submittedCount(runs), 1)
})

test('mission draft needs a title and respects the length limits', () => {
  assert.equal(validateMissionDraft({ title: ' ', brief: '' }), 'Напишите название миссии.')
  assert.ok(validateMissionDraft({ title: 'я'.repeat(81), brief: '' }))
  assert.ok(validateMissionDraft({ title: 'Ок', brief: 'я'.repeat(401) }))
  assert.equal(validateMissionDraft({ title: 'Ок', brief: '' }), null)
  assert.equal(markTotal({ mechanics: 5, logic: 4, creativity: 10 }), 19)
})

test('database errors turn into short Russian messages', () => {
  assert.match(missionErrorText({ code: '55000', message: 'mission in progress' }), /уже есть миссия/)
  assert.match(missionErrorText({ message: 'no missions' }), /нет ни одной миссии/)
  assert.match(missionErrorText({ code: 'PGRST202' }), /ещё не подключены/)
  assert.match(missionErrorText(new Error('boom')), /Не получилось/)
})

test('client calls the right functions with the right arguments', async () => {
  const calls: Array<{ fn: string; args?: Record<string, unknown> }> = []
  const client: MissionRpcClient = {
    rpc: async (fn, args) => {
      calls.push({ fn, args })
      if (fn === 'tlc_mission_spin') return { data: { id: 'r', title: 'Т', brief: '', status: 'active' }, error: null }
      if (fn === 'tlc_mission_current') return { data: { current: null, history: [] }, error: null }
      if (fn === 'tlc_teacher_mission_grade') return { data: 14, error: null }
      return { data: null, error: { code: '42501', message: 'denied' } }
    },
  }
  assert.equal((await spinMission(client)).title, 'Т')
  assert.deepEqual(await loadMissionState(client), { current: null, history: [] })
  assert.equal(await gradeMission('r', { mechanics: 4, logic: 4, creativity: 6 }, client), 14)
  assert.deepEqual(calls[2], { fn: 'tlc_teacher_mission_grade', args: { p_run: 'r', p_mechanics: 4, p_logic: 4, p_creativity: 6 } })
  await assert.rejects(() => import('../src/lib/missions-client.ts').then((m) => m.submitMission(client)))
})
