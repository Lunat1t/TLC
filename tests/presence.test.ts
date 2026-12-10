import assert from 'node:assert/strict'
import test from 'node:test'
import {
  PRESENCE_ONLINE_MS,
  isMissingPresenceMigration,
  isStudentOffline,
  loadOnlineStudents,
  markBuilt,
  pageProgress,
  parseOnlineStudents,
  pingPresence,
  reportActivity,
  setSkill,
  studentStatus,
  type ClassRpcClient,
} from '../src/lib/presence.ts'

function students() {
  return parseOnlineStudents([
    { student_id: 'a', nickname: 'Аня', group_id: 'g', group_name: 'Группа 1', online: true, instruction_id: 'i1', title: 'Робот (0001)', kit: 'spike', page: 5, pages: 20, built_at: null },
    { student_id: 'b', nickname: 'Боря', online: true },
    { student_id: 'c', nickname: 'Вика', online: false, instruction_id: 'i1', title: 'Старый', page: 2, pages: 20 },
    { student_id: 'd', nickname: 'Гоша', online: true, instruction_id: 'i1', page: 20, pages: 20, built_at: '2026-12-10T10:00:00Z' },
    { nickname: 'без id' },
    null,
  ])
}

test('online students are parsed and progress is hidden for offline ones', () => {
  const [a, b, c, d] = students()
  assert.equal(students().length, 4)
  assert.deepEqual([a.studentId, a.groupName, a.title, a.page, a.pages, a.built], ['a', 'Группа 1', 'Робот (0001)', 5, 20, false])
  assert.equal(b.instructionId, null)
  // У оффлайн-ученика ход сборки не показывается, даже если база его прислала.
  assert.deepEqual([c.online, c.instructionId, c.title, c.page], [false, null, null, null])
  assert.equal(d.built, true)
  assert.deepEqual(parseOnlineStudents(null), [])
})

test('student status: offline, idle, building and built', () => {
  const [a, b, c, d] = students()
  assert.equal(studentStatus(a), 'building')
  assert.equal(studentStatus(b), 'idle')
  assert.equal(studentStatus(c), 'offline')
  assert.equal(studentStatus(d), 'built')
})

test('page progress is bounded to 0-100', () => {
  assert.equal(pageProgress({ page: 5, pages: 20 }), 25)
  assert.equal(pageProgress({ page: null, pages: 20 }), 0)
  assert.equal(pageProgress({ page: 30, pages: 20 }), 100)
  assert.equal(pageProgress({ page: 1, pages: 0 }), 0)
})

test('online window matches the 90 seconds used by the database', async () => {
  assert.equal(PRESENCE_ONLINE_MS, 90_000)
  const { readFileSync } = await import('node:fs')
  const sql = readFileSync(new URL('../supabase/migrations/20261210120000_student_presence.sql', import.meta.url), 'utf8')
  assert.ok(sql.includes("interval '90 seconds'"))
})

test('missing migration and offline errors are told apart', () => {
  assert.equal(isMissingPresenceMigration({ code: 'PGRST202' }), true)
  assert.equal(isMissingPresenceMigration({ message: 'function public.tlc_students_online does not exist' }), true)
  assert.equal(isMissingPresenceMigration({ code: '42501', message: 'forbidden' }), false)
  assert.equal(isMissingPresenceMigration(null), false)
  assert.equal(isStudentOffline({ code: '55000' }), true)
  assert.equal(isStudentOffline({ code: '42501' }), false)
  assert.equal(isStudentOffline(null), false)
})

test('presence actions call the expected database functions', async () => {
  const calls: Array<[string, Record<string, unknown> | undefined]> = []
  const client: ClassRpcClient = {
    async rpc(name, args) {
      calls.push([name, args])
      return { data: name === 'tlc_students_online' ? [{ student_id: 'a', nickname: 'Аня', online: true }] : null, error: null }
    },
  }
  await pingPresence(client)
  await reportActivity(client, 'inst', 3, 10)
  await markBuilt(client)
  await setSkill(client, 'stu', 'card', 'logic', true)
  assert.equal((await loadOnlineStudents(client)).length, 1)
  assert.deepEqual(calls, [
    ['tlc_presence_ping', undefined],
    ['tlc_presence_ping', { p_instruction_id: 'inst', p_page: 3, p_pages: 10 }],
    ['tlc_presence_mark_built', undefined],
    ['tlc_roadmap_set_student_skill', { p_student_id: 'stu', p_card_id: 'card', p_skill: 'logic', p_done: true }],
    ['tlc_students_online', undefined],
  ])
  const failing: ClassRpcClient = { async rpc() { return { data: null, error: { code: '55000', message: 'student offline' } } } }
  await assert.rejects(() => setSkill(failing, 'stu', 'card', 'logic', true))
  await assert.rejects(() => markBuilt(failing))
  // Пульс не бросает: ученик не из школы или без миграции просто не отмечается.
  await pingPresence(failing)
})

test('reader shows one «Собрал робота» button for tracked students and no old lesson code', async () => {
  const { readFileSync } = await import('node:fs')
  const reader = readFileSync(new URL('../src/components/instructions/pdf-reader.tsx', import.meta.url), 'utf8')
  assert.ok(reader.includes('Собрал робота'))
  assert.equal(reader.includes('Финальный шаг! Куда дальше?'), false)
  assert.ok(reader.includes('isFinalPage && tracking && presenceOk'))
  assert.ok(reader.includes('markBuilt(presenceClient)'))
  assert.equal(reader.includes('class-session'), false)
})

test('the database rejects grading of offline students and drops the old lesson sessions', async () => {
  const { readFileSync } = await import('node:fs')
  const sql = readFileSync(new URL('../supabase/migrations/20261210120000_student_presence.sql', import.meta.url), 'utf8')
  assert.ok(sql.includes("raise exception 'student offline' using errcode = '55000'"))
  assert.ok(sql.includes('drop table if exists tlc_learning.class_sessions'))
  assert.ok(sql.includes('drop function if exists public.tlc_class_start_for(uuid[])'))
})
