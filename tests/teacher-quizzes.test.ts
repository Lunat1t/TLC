import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  QUIZ_POINTS_MAX,
  QUIZ_POINTS_MIN,
  QUIZ_RANK_MAX,
  QUIZ_RANK_IDEAS,
  QUIZ_RANK_TOPICS,
  clampQuizPoints,
  clampQuizRank,
  draftFromQuestion,
  emptyQuestionDraft,
  parseStudentTeacherQuiz,
  parseTeacherQuizzes,
  questionsLabel,
  quizErrorText,
  quizRankCoverage,
  quizRankIdeas,
  quizRankLabel,
  quizRankTopics,
  quizTotalPoints,
  validateQuestionDraft,
} from '../src/lib/teacher-quizzes.ts'

const sql = readFileSync(new URL('../supabase/migrations/20261213090000_teacher_quizzes.sql', import.meta.url), 'utf8')
const rankSql = readFileSync(new URL('../supabase/migrations/20261213120000_teacher_quiz_min_rank.sql', import.meta.url), 'utf8')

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
    id: 'q1', title: 'Шестерёнки', isOpen: true, minRank: 0, updatedAt: '2026-12-12T10:00:00Z', studentsAnswered: 3,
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

test('ранг квиза: от Железа до Прайма, по умолчанию все ранги', () => {
  assert.equal(QUIZ_RANK_MAX, 7)
  assert.equal(clampQuizRank(undefined), 0)
  assert.equal(clampQuizRank(3.7), 3)
  assert.equal(clampQuizRank(99), QUIZ_RANK_MAX)
  assert.equal(clampQuizRank(-2), 0)
  assert.equal(quizRankLabel(0), 'Все ранги')
  assert.equal(quizRankLabel(3), 'От ранга Золото и выше')
  assert.equal(quizErrorText('invalid rank'), 'Такого ранга нет. Выберите ранг из списка.')
  const [quiz] = parseTeacherQuizzes([{ id: 'q', title: 'Т', is_open: false, min_rank: 3, questions: [] }])
  assert.equal(quiz?.minRank, 3)
})

test('случайный раунд: вопросы из разных квизов, повторение помечено и даёт свои очки', () => {
  const round = parseStudentTeacherQuiz({
    quiz: { id: 'review-2026-12-13', title: 'Повторение: Вопросы учителя', teacher: '', review: true },
    questions: [
      { id: 'a', title: 'Шестерёнки', prompt: 'Вопрос?', options: ['да', 'нет'], points: 1, review: true },
      { id: 'b', title: 'Датчики', prompt: 'Ещё?', options: ['да', 'нет'], points: 0, review: true },
    ],
  })
  assert.ok(round)
  assert.deepEqual(round.quiz.questions.map((q) => q.concept), ['Шестерёнки', 'Датчики'])
  assert.deepEqual(round.quiz.questions.map((q) => q.review), [true, true])
  assert.deepEqual(round.quiz.questions.map((q) => q.points), [1, 0])
})

test('база: квиз виден ученикам своего ранга и выше, раунд берёт вопросы из всех видимых квизов', () => {
  assert.match(rankSql, /min_rank integer not null default 0/)
  assert.match(rankSql, /q\.min_rank = 0 or tlc_learning\.student_rank\(p_student\) >= q\.min_rank/)
  const forMe = rankSql.slice(rankSql.indexOf('function public.tlc_teacher_quiz_for_me'), rankSql.indexOf('function public.tlc_teacher_quiz_answer'))
  assert.ok(forMe.length > 0)
  assert.doesNotMatch(forMe, /'correct'/)
  assert.match(forMe, /order by random\(\) limit 5/)
  assert.match(forMe, /teacher_review_today\(v_uid\) = 0/)
})

test('база: повторение не меняет статистику и не даёт фармить очки', () => {
  assert.match(rankSql, /where teacher_question_id is not null and not review/)
  assert.match(rankSql, /teacher_review_today\(v_uid\) >= 5/)
  assert.match(rankSql, /function tlc_learning\.teacher_quiz_review_points/)
  const stats = rankSql.slice(rankSql.indexOf('function public.tlc_teacher_quizzes'), rankSql.indexOf('revoke all'))
  assert.match(stats, /and not l\.review/)
})

test('у каждого ранга есть рекомендованные темы', () => {
  assert.equal(QUIZ_RANK_TOPICS.length, QUIZ_RANK_MAX + 1)
  assert.ok(QUIZ_RANK_TOPICS.every((topic) => topic.trim().length > 0))
  assert.equal(quizRankTopics(3), 'Золото: циклы, переменные, простое движение по линии')
  assert.match(quizRankTopics(99), /^Прайм: /)
})

test('подсказка в окне квиза: идеи вопросов на каждый ранг и счёт квизов по рангам', () => {
  assert.equal(QUIZ_RANK_IDEAS.length, QUIZ_RANK_MAX + 1)
  assert.ok(QUIZ_RANK_IDEAS.every((ideas) => ideas.length >= 2 && ideas.every((idea) => idea.trim().length > 0)))
  assert.deepEqual(quizRankIdeas(99), QUIZ_RANK_IDEAS[QUIZ_RANK_MAX])
  assert.deepEqual(quizRankCoverage([]), [0, 0, 0, 0, 0, 0, 0, 0])
  assert.deepEqual(quizRankCoverage([{ minRank: 0 }, { minRank: 3 }, { minRank: 3 }, { minRank: 42 }]), [1, 0, 0, 2, 0, 0, 0, 1])
})
