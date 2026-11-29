import assert from 'node:assert/strict'
import test from 'node:test'
import {
  CLASS_CHANGED_EVENT,
  CLASS_OFFLINE_MS,
  endClass,
  isMissingClassMigration,
  pageProgress,
  parseBoard,
  parseStudentClass,
  parseStudents,
  setSkill,
  startClassFor,
  tileStatus,
  type ClassRpcClient,
} from '../src/lib/class-session.ts'

const now = Date.parse('2026-11-29T10:00:00Z')
const iso = (msAgo: number) => new Date(now - msAgo).toISOString()

function board() {
  return parseBoard({
    session_id: 's1',
    status: 'active',
    participants: [
      { student_id: 'a', nickname: 'Аня', joined: true, last_seen_at: iso(1000), instruction_id: 'i1', title: 'Робот (0001)', kit: 'spike', page: 5, pages: 20, built_at: null, card_id: 'c1', mechanics_points: 2, logic_points: 1, creativity_points: 0, done: ['mechanics', 'bogus'] },
      { student_id: 'b', nickname: 'Боря', joined: true, last_seen_at: iso(1000), instruction_id: null },
      { student_id: 'e', nickname: 'Эля', joined: false, last_seen_at: iso(CLASS_OFFLINE_MS + 5000) },
      { student_id: 'c', nickname: 'Вика', joined: true, last_seen_at: iso(CLASS_OFFLINE_MS + 1), instruction_id: 'i1', page: 2, pages: 20 },
      { student_id: 'd', nickname: 'Гоша', joined: true, last_seen_at: iso(CLASS_OFFLINE_MS + 1), instruction_id: 'i1', built_at: iso(500) },
      { nickname: 'без id' },
    ],
  })!
}

test('class board parsing keeps only valid participants and skills', () => {
  const b = board()
  assert.equal(b.participants.length, 5)
  assert.deepEqual(b.participants[0].done, ['mechanics'])
  assert.deepEqual(b.participants[0].points, { mechanics: 2, logic: 1, creativity: 0 })
  assert.equal(b.participants[0].cardId, 'c1')
  assert.equal(b.participants[1].cardId, null)
  assert.equal(parseBoard(null), null)
  assert.equal(parseBoard({ participants: [] }), null)
})

test('tile status: waiting, building, built and offline', () => {
  const [a, b, e, c, d] = board().participants
  assert.equal(tileStatus(a, now), 'building')
  assert.equal(tileStatus(b, now), 'waiting')
  // Приглашённый, но не вошедший: ждёт входа, а не «нет связи», как бы давно его пригласили.
  assert.equal(tileStatus(e, now), 'invited')
  assert.equal(tileStatus(c, now), 'offline')
  // «Собрал» важнее потери связи: ученик уже закончил.
  assert.equal(tileStatus(d, now), 'built')
})

test('page progress is bounded to 0-100', () => {
  assert.equal(pageProgress({ page: 5, pages: 20 }), 25)
  assert.equal(pageProgress({ page: null, pages: 20 }), 0)
  assert.equal(pageProgress({ page: 30, pages: 20 }), 100)
  assert.equal(pageProgress({ page: 1, pages: 0 }), 0)
})

test('student class and missing migration detection', () => {
  assert.deepEqual(parseStudentClass({ session_id: 's', teacher_name: 'Мария', joined: true }), { sessionId: 's', teacherName: 'Мария', joined: true })
  assert.equal(parseStudentClass(null), null)
  assert.equal(isMissingClassMigration({ code: 'PGRST202' }), true)
  assert.equal(isMissingClassMigration({ message: 'function public.tlc_class_board does not exist' }), true)
  assert.equal(isMissingClassMigration({ code: '42501', message: 'forbidden' }), false)
  assert.equal(isMissingClassMigration(null), false)
})

test('class actions call the expected database functions', async () => {
  const calls: Array<[string, Record<string, unknown> | undefined]> = []
  const client: ClassRpcClient = {
    async rpc(name, args) {
      calls.push([name, args])
      return { data: name === 'tlc_class_start_for' ? { session_id: 'new' } : null, error: null }
    },
  }
  assert.equal(await startClassFor(client, ['a', 'b']), 'new')
  await setSkill(client, 'stu', 'card', 'logic', true)
  assert.deepEqual(calls, [
    ['tlc_class_start_for', { p_student_ids: ['a', 'b'] }],
    ['tlc_roadmap_set_student_skill', { p_student_id: 'stu', p_card_id: 'card', p_skill: 'logic', p_done: true }],
  ])
  const failing: ClassRpcClient = { async rpc() { return { data: null, error: { code: '42501', message: 'nope' } } } }
  await assert.rejects(() => startClassFor(failing, ['a']))
})

test('reader finishes with one «Собрал робота» button inside a lesson and without the old links', async () => {
  const { readFileSync } = await import('node:fs')
  const reader = readFileSync(new URL('../src/components/instructions/pdf-reader.tsx', import.meta.url), 'utf8')
  assert.ok(reader.includes('Собрал робота'))
  assert.equal(reader.includes('Финальный шаг! Куда дальше?'), false)
  assert.equal(reader.includes('>\n              В редактор\n'), false)
  // Кнопка и отправка хода работают только в уроке: без него конец инструкции ничего не показывает.
  assert.ok(reader.includes('isFinalPage && lessonId && instructionId'))
  assert.ok(reader.includes('markBuilt(classClient, lessonId)'))
})

test('teachable students are parsed with their groups', () => {
  assert.deepEqual(
    parseStudents([{ student_id: 'a', nickname: 'Аня', group_id: 'g', group_name: 'Группа 1' }, { student_id: 'b' }, { nickname: 'без id' }, null]),
    [{ studentId: 'a', nickname: 'Аня', groupId: 'g', groupName: 'Группа 1' }, { studentId: 'b', nickname: 'Ученик', groupId: null, groupName: null }]
  )
  assert.deepEqual(parseStudents(null), [])
})

test('начало и конец урока сообщают вкладке, чтобы кнопка в рамке обновилась', async () => {
  const events: string[] = []
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { dispatchEvent: (event: Event) => events.push(event.type) } })
  try {
    const client: ClassRpcClient = { async rpc() { return { data: { session_id: 's1' }, error: null } } }
    await startClassFor(client, ['a'])
    await endClass(client, 's1')
    assert.deepEqual(events, [CLASS_CHANGED_EVENT, CLASS_CHANGED_EVENT])
  } finally {
    if (previous) Object.defineProperty(globalThis, 'window', previous)
    else Reflect.deleteProperty(globalThis, 'window')
  }
})
