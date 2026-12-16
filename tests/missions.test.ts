import assert from 'node:assert/strict'
import test from 'node:test'
import {
  MISSION_MAX_POINTS,
  MISSION_SKILLS,
  markTotal,
  missionErrorText,
  missionStep,
  parseMissionCards,
  parseMissionPrograms,
  parseMissionState,
  parseTeacherMissionRuns,
  parseTeacherMissions,
  submittedCount,
  validateMissionDraft,
  validateMissionSubmission,
} from '../src/lib/missions.ts'
import {
  cancelMission,
  drawMissions,
  gradeMission,
  loadMissionState,
  pickMission,
  submitMission,
  type MissionRpcClient,
} from '../src/lib/missions-client.ts'

test('creativity is worth twice as much as mechanics or logic', () => {
  const max = Object.fromEntries(MISSION_SKILLS.map((s) => [s.id, s.max]))
  assert.deepEqual(max, { mechanics: 5, logic: 5, creativity: 10 })
  assert.equal(MISSION_MAX_POINTS, 20)
  assert.ok(MISSION_SKILLS.every((s) => s.hint.length > 0), 'ученик видит, за что ставят каждую оценку')
})

test('state parsing keeps graded marks only and drops broken rows', () => {
  const state = parseMissionState({
    current: { id: 'r1', title: 'Робот-сторож', brief: 'Охраняй', status: 'active', mechanics: 4 },
    offer: [{ title: 'не должна быть видна' }],
    can_swap: false,
    history: [
      { id: 'r0', title: 'Робот-танцор', brief: '', status: 'graded', mechanics: 9, logic: 3, creativity: 10, points: 22 },
      { id: 'bad', title: 'x', status: 'unknown' },
    ],
  })
  assert.equal(state.current?.marks, null)
  assert.equal(state.offer, null, 'пока есть миссия, карт нет')
  assert.equal(state.canSwap, false)
  assert.equal(state.history.length, 1)
  // Оценки не выходят за шкалу, даже если база вернёт лишнее.
  assert.deepEqual(state.history[0].marks, { mechanics: 5, logic: 3, creativity: 10 })
  assert.equal(state.history[0].points, 20)
  assert.deepEqual(parseMissionState(null), { current: null, offer: null, canSwap: true, history: [] })
})

test('offered cards keep their places so the picked number matches the database', () => {
  const state = parseMissionState({ current: null, offer: [{ title: 'А', brief: 'а' }, null, { title: 'В' }] })
  assert.deepEqual(state.offer, [{ title: 'А', brief: 'а' }, { title: '', brief: '' }, { title: 'В', brief: '' }])
  assert.equal(parseMissionCards('x'), null)
  assert.equal(parseMissionState({ offer: [] }).offer, null)
})

test('submitted work: program info and note are read from the run', () => {
  const [run] = parseTeacherMissionRuns([
    { id: 'a', student_id: 's', nickname: 'Аня', title: 'Т', status: 'submitted', project_name: 'Мой робот', project_hub: 'spike', project_blocks: 12.7, note: 'Едет' },
  ])
  assert.deepEqual(run.program, { name: 'Мой робот', hub: 'spike', blocks: 12 })
  assert.equal(run.note, 'Едет')
  const [bare] = parseTeacherMissionRuns([{ id: 'b', student_id: 's', title: 'Т', status: 'submitted', project_name: ' ' }])
  assert.equal(bare.program, null)
  assert.equal(bare.note, '')
  assert.deepEqual(parseMissionPrograms([{ id: 'p', name: 'Робот', hub: 'ev3' }, { id: 'q', name: ' ' }, { name: 'без id' }]), [{ id: 'p', name: 'Робот', hub: 'ev3' }])
})

test('steps: pick, build, hand in, grade', () => {
  const run = (status: string) => parseMissionState({ current: { id: 'r', title: 'Т', status } }).current
  assert.equal(missionStep(null), 0)
  assert.equal(missionStep(run('active')), 1)
  assert.equal(missionStep(run('submitted')), 3, 'сдано — шаг «Сдай» пройден, ждём оценку')
})

test('a submission needs a program or a few words about the robot', () => {
  assert.match(validateMissionSubmission({ projectId: null, note: '  ' }) ?? '', /Выбери программу/)
  assert.equal(validateMissionSubmission({ projectId: 'p', note: '' }), null)
  assert.equal(validateMissionSubmission({ projectId: null, note: 'Едет по линии' }), null)
  assert.ok(validateMissionSubmission({ projectId: 'p', note: 'я'.repeat(201) }))
})

test('teacher missions and runs are parsed defensively', () => {
  assert.deepEqual(parseTeacherMissions([{ id: 'm', title: 'Т', brief: 'Б', is_open: false }, { id: 5 }]), [{ id: 'm', title: 'Т', brief: 'Б', isOpen: false }])
  const runs = parseTeacherMissionRuns([
    { id: 'a', student_id: 's1', nickname: 'Аня', title: 'Т', status: 'submitted' },
    { id: 'b', student_id: 's2', nickname: 'Боря', title: 'Т', status: 'active' },
    { id: 'c', title: 'без ученика', status: 'active' },
    { id: 'd', student_id: 's3', title: 'Брошена', status: 'dropped' },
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
  // Тот же код 55000, но другая причина: смена миссии уже была сегодня.
  assert.match(missionErrorText({ code: '55000', message: 'mission swap used' }), /раз в день/)
  assert.match(missionErrorText({ message: 'empty submission' }), /Выбери программу/)
  assert.match(missionErrorText({ message: 'program not found' }), /Программа не найдена/)
  assert.match(missionErrorText({ message: 'no offer' }), /Вытяни их ещё раз/)
  assert.match(missionErrorText({ message: 'no missions' }), /нет ни одной миссии/)
  assert.match(missionErrorText({ code: 'PGRST202' }), /ещё не подключены/)
  assert.match(missionErrorText(new Error('boom')), /Не получилось/)
})

test('client calls the right functions with the right arguments', async () => {
  const calls: Array<{ fn: string; args?: Record<string, unknown> }> = []
  const client: MissionRpcClient = {
    rpc: async (fn, args) => {
      calls.push({ fn, args })
      if (fn === 'tlc_mission_draw') return { data: [{ title: 'А', brief: '' }, { title: 'Б', brief: '' }, { title: 'В', brief: '' }], error: null }
      if (fn === 'tlc_mission_pick') return { data: { id: 'r', title: 'Б', brief: '', status: 'active' }, error: null }
      if (fn === 'tlc_mission_current') return { data: { current: null, offer: null, can_swap: true, history: [] }, error: null }
      if (fn === 'tlc_mission_submit') return { data: { id: 'r', title: 'Б', status: 'submitted' }, error: null }
      if (fn === 'tlc_teacher_mission_grade') return { data: 14, error: null }
      return { data: null, error: { code: '42501', message: 'denied' } }
    },
  }
  assert.equal((await drawMissions(client)).length, 3)
  assert.equal((await pickMission(1, client)).title, 'Б')
  assert.deepEqual(calls[1], { fn: 'tlc_mission_pick', args: { p_index: 1 } })
  await submitMission({ projectId: 'p1', note: '  Едет  ' }, client)
  assert.deepEqual(calls[2], { fn: 'tlc_mission_submit', args: { p_project: 'p1', p_note: 'Едет' } })
  assert.deepEqual(await loadMissionState(client), { current: null, offer: null, canSwap: true, history: [] })
  assert.equal(await gradeMission('r', { mechanics: 4, logic: 4, creativity: 6 }, client), 14)
  assert.deepEqual(calls[4], { fn: 'tlc_teacher_mission_grade', args: { p_run: 'r', p_mechanics: 4, p_logic: 4, p_creativity: 6 } })
  await assert.rejects(() => cancelMission(client))
})
