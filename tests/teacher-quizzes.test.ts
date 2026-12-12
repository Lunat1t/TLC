import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  QUIZ_POINTS_MAX,
  QUIZ_POINTS_MIN,
  clampQuizPoints,
  draftFromQuestion,
  emptyQuestionDraft,
  parseStudentTeacherQuiz,
  parseTeacherQuizzes,
  questionsLabel,
  quizErrorText,
  quizTotalPoints,
  validateQuestionDraft,
} from '../src/lib/teacher-quizzes.ts'

const sql = readFileSync(new URL('../supabase/migrations/20261213090000_teacher_quizzes.sql', import.meta.url), 'utf8')

test('квизы преподавателя разбираются, лишнее отбрасывается', () => {
  const list = parseTeacherQuizzes([
    {
      id: 'q1', title: 'Шестерёнки', is_open: true, updated_at: '2026-12-12T10:00:00Z', students_answered: 3,
      questions: [
        { id: 'a', prompt: 'Вопрос?', options: ['да', 'нет'], correct: 'да', explanation: ' ', points: 4, answered: 3, answered_right: 2 },
        { id: 'b', prompt: 'Один ответ', options: ['да'], correct: 'да' },
        { prompt: 'Без id', options: ['да', 'нет'] },
      ],
    },
    { title: 'Без id' },
    'мусор',
  ])
  assert.equal(list.length, 1)
  assert.deepEqual(list[0], {
    id: 'q1', title: 'Шестерёнки', isOpen: true, updatedAt: '2026-12-12T10:00:00Z', studentsAnswered: 3,
    questions: [{ id: 'a', prompt: 'Вопрос?', options: ['да', 'нет'], correct: 'да', explanation: null, points: 4, answered: 3, answeredRight: 2 }],
  })
  assert.equal(quizTotalPoints(list[0]), 4)
  assert.deepEqual(parseTeacherQuizzes(null), [])
})

test('квиз для ученика приходит без правильных ответов и помечен как вопрос учителя', () => {
  const quiz = parseStudentTeacherQuiz({
    quiz: { id: 'q1', title: 'Шестерёнки', teacher: 'Бах' },
    questions: [{ id: 'a', prompt: 'Вопрос?', options: ['да', 'нет'], points: 40, correct: 'да' }],
  })
  assert.ok(quiz)
  assert.equal(quiz.title, 'Шестерёнки')
  assert.equal(quiz.quiz.questions.length, 1)
  const question = quiz.quiz.questions[0]
  assert.equal(question.source, 'teacher')
  assert.equal(question.points, QUIZ_POINTS_MAX)
  assert.ok(!('correct' in question))
  assert.equal(parseStudentTeacherQuiz({ quiz: null }), null)
  assert.equal(parseStudentTeacherQuiz({ quiz: { id: 'q1' }, questions: [] }), null)
})

test('черновик вопроса проверяется так же, как в базе', () => {
  const draft = { ...emptyQuestionDraft(), prompt: '  Сколько оборотов в 720°? ', options: ['2', ' 1 ', '', '4'], correctIndex: 0, points: 3 }
  assert.deepEqual(validateQuestionDraft(draft), {
    ok: true, prompt: 'Сколько оборотов в 720°?', options: ['2', '1', '4'], correct: '2', explanation: null, points: 3,
  })
  assert.equal(validateQuestionDraft({ ...draft, prompt: ' ' }).ok, false)
  assert.equal(validateQuestionDraft({ ...draft, correctIndex: 2 }).ok, false, 'верный ответ пустой')
  assert.equal(validateQuestionDraft({ ...draft, options: ['2', '', '', ''] }).ok, false, 'один ответ')
  assert.equal(validateQuestionDraft({ ...draft, options: ['2', '2'] }).ok, false, 'одинаковые ответы')
  assert.equal(validateQuestionDraft({ ...draft, points: 0 }).ok, false)
  assert.equal(validateQuestionDraft({ ...draft, points: 11 }).ok, false)
  assert.equal(validateQuestionDraft({ ...draft, options: ['1', '2', '3', '4', '5', '6', '7'] }).ok, false)
})

test('очки вопроса от 1 до 10, черновик берёт верный ответ по тексту', () => {
  assert.equal(clampQuizPoints(0), QUIZ_POINTS_MIN)
  assert.equal(clampQuizPoints(99), QUIZ_POINTS_MAX)
  assert.equal(clampQuizPoints('5'), 5)
  assert.equal(clampQuizPoints('abc'), 2)
  const draft = draftFromQuestion({ id: 'a', prompt: 'В?', options: ['x', 'y', 'z'], correct: 'z', explanation: null, points: 7, answered: 0, answeredRight: 0 })
  assert.equal(draft.correctIndex, 2)
  assert.equal(draft.points, 7)
})

test('подписи и ошибки понятны преподавателю', () => {
  assert.equal(questionsLabel(1), '1 вопрос')
  assert.equal(questionsLabel(3), '3 вопроса')
  assert.equal(questionsLabel(5), '5 вопросов')
  assert.equal(questionsLabel(11), '11 вопросов')
  assert.equal(questionsLabel(22), '22 вопроса')
  assert.equal(quizErrorText({ message: 'quiz has no questions' }), 'Сначала добавьте хотя бы один вопрос.')
  assert.match(quizErrorText(new Error('boom')), /Не получилось сохранить/)
})

test('база: правильный ответ ученику не отдаётся, вопрос проходится один раз, очки в журнале «Знания»', () => {
  const forMe = sql.slice(sql.indexOf('function public.tlc_teacher_quiz_for_me'), sql.indexOf('function public.tlc_teacher_quiz_answer'))
  assert.ok(forMe.length > 0)
  assert.doesNotMatch(forMe, /'correct'/)
  assert.match(sql, /create unique index if not exists knowledge_log_teacher_once/)
  assert.match(sql, /insert into tlc_learning\.knowledge_log \(student_id, teacher_question_id, correct, points\)/)
  assert.match(sql, /check \(points between 1 and 10\)/)
})

test('база: квиз не тратит дневной лимит теста и виден по тем же правилам, что «Ученики»', () => {
  const today = sql.slice(sql.indexOf('function tlc_learning.knowledge_today'), sql.indexOf('function tlc_learning.require_own_quiz'))
  assert.match(today, /l\.question_id is not null/)
  assert.match(sql, /tm\.org_role = 'school_admin' or o\.plan = 'school_mini' or g\.teacher_id = q\.teacher_id/)
  assert.match(sql, /has_active_subscription\('org', q\.org_id\)/)
})

test('база: удаление только скрывает вопросы и квизы, очки учеников остаются', () => {
  const del = sql.slice(sql.indexOf('function public.tlc_teacher_question_delete'), sql.indexOf('function public.tlc_teacher_quiz_for_me'))
  assert.match(del, /set archived_at = now\(\)/)
  assert.doesNotMatch(del, /delete from/)
  assert.doesNotMatch(sql.slice(sql.indexOf('function public.tlc_teacher_quiz_delete')), /delete from tlc_learning\.teacher_quizzes/)
})

test('у учителя на главном экране есть кнопка «Квизы»', async () => {
  const { getVisibleMainNavTabs } = await import('../src/lib/navigation-shell.ts')
  const tabs = getVisibleMainNavTabs({ userId: 'u', role: 'teacher' })
  assert.ok(tabs.some((t) => t.path === '/teacher/quizzes' && t.label === 'Квизы'))
  assert.ok(!getVisibleMainNavTabs({ userId: 'u', role: 'student' }).some((t) => t.path === '/teacher/quizzes'))
})
