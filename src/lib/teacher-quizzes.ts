/**
 * Квизы преподавателя: свои вопросы с вариантами и очками, как в Kahoot. Хранение и проверка ответов —
 * в базе (`tlc_teacher_*`), здесь только разбор ответов функций, проверка черновика вопроса и общие правила.
 * Очки за верные ответы идут в «Знание» ученика (тот же журнал, что у теста урока).
 */
import type { KnowledgeQuiz } from "./knowledge"
import { rankNames } from "./student-level.ts"

export const QUIZ_TITLE_MAX = 120
export const QUIZ_PROMPT_MAX = 500
export const QUIZ_OPTION_MAX = 160
export const QUIZ_EXPLANATION_MAX = 500
export const QUIZ_OPTIONS_MIN = 2
export const QUIZ_OPTIONS_MAX = 6
export const QUIZ_POINTS_MIN = 1
export const QUIZ_POINTS_MAX = 10
/** Очки нового вопроса по умолчанию: столько же, сколько у простого вопроса теста «Знание». */
export const QUIZ_POINTS_DEFAULT = 2

export interface TeacherQuestion {
  id: string
  prompt: string
  options: string[]
  correct: string
  explanation: string | null
  points: number
  /** Сколько учеников ответили и сколько из них верно. */
  answered: number
  answeredRight: number
}

export interface TeacherQuiz {
  id: string
  title: string
  isOpen: boolean
  /** Минимальный ранг: квиз видят ученики с этим рангом и выше (0 — все). */
  minRank: number
  updatedAt: string
  studentsAnswered: number
  questions: TeacherQuestion[]
}

export interface QuestionDraft {
  prompt: string
  options: string[]
  /** Номер верного варианта в `options`. */
  correctIndex: number
  explanation: string
  points: number
}

/** Квиз учителя для ученика: заголовок и вопросы без правильных ответов. */
export interface StudentTeacherQuiz {
  id: string
  title: string
  teacher: string
  quiz: KnowledgeQuiz
}

function obj(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {}
}

function count(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0
}

function text(value: unknown): string {
  return typeof value === "string" ? value : ""
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((o): o is string => typeof o === "string") : []
}

export const QUIZ_RANK_MAX = rankNames.length - 1

export function clampQuizRank(value: unknown): number {
  const n = Math.trunc(Number(value))
  if (!Number.isFinite(n)) return 0
  return Math.min(QUIZ_RANK_MAX, Math.max(0, n))
}

/** Рекомендованные темы квизов по рангам, от простого к соревновательному. Индекс — номер ранга в rankNames. */
export const QUIZ_RANK_TOPICS: readonly string[] = [
  "детали, хаб, моторы, сборка по инструкции, безопасность",
  "движение: моторы, скорость, повороты, первые программы",
  "датчики цвета, расстояния и касания, условие «если»",
  "циклы, переменные, простое движение по линии",
  "механика: передачи, редукторы, рычаги, расчёт скорости",
  "точность: гироскоп, точные повороты, P-регулятор на линии",
  "регламенты, стратегия заезда, поиск ошибок, Python в Pybricks",
  "ПИД-регулятор и задачи уровня Роботека, например перенос кубиков по линии",
]

/**
 * Идеи вопросов для подсказки в окне квиза: по три коротких примера на ранг, в том же порядке, что
 * QUIZ_RANK_TOPICS. Это примеры для преподавателя, ученик их не видит.
 */
export const QUIZ_RANK_IDEAS: readonly (readonly string[])[] = [
  ["Как называется деталь, к которой подключают моторы и датчики?", "Что сделать перед запуском робота на столе?", "Какой порт хаба подходит для датчика?"],
  ["Что изменится, если задать мотору скорость −50?", "Как повернуть робота на месте двумя моторами?", "Какой блок запускает программу?"],
  ["Какой датчик отличит чёрную линию от белого поля?", "Что сделает робот в блоке «если» при расстоянии меньше 10 см?", "Чем датчик касания отличается от датчика расстояния?"],
  ["Сколько раз выполнится цикл «повторить 4»?", "Зачем хранить скорость в переменной?", "Почему робот съезжает с линии на повороте?"],
  ["Как изменится скорость, если малая шестерня ведёт большую?", "Что даёт редуктор: силу или скорость?", "Сколько оборотов сделает колесо при передаче 1:3?"],
  ["Зачем обнулять гироскоп перед поворотом?", "Что делает P-регулятор, когда робот уходит от линии?", "Почему робот поворачивает на 95° вместо 90°?"],
  ["Что регламент говорит о размере робота?", "Как найти ошибку, если робот каждый раз останавливается в одном месте?", "Как в Pybricks задать скорость мотору?"],
  ["За что отвечает D в ПИД-регуляторе?", "Почему робот виляет на линии при большом коэффициенте?", "Как разбить задачу с кубиками на подпрограммы?"],
]

/** Идеи вопросов для ранга квиза. */
export function quizRankIdeas(rank: number): readonly string[] {
  return QUIZ_RANK_IDEAS[clampQuizRank(rank)] ?? []
}

/** Сколько квизов учителя рассчитано на каждый ранг (по полю «Кто видит квиз»), всего 8 чисел. */
export function quizRankCoverage(quizzes: readonly Pick<TeacherQuiz, "minRank">[]): number[] {
  const counts = Array.from({ length: QUIZ_RANK_MAX + 1 }, () => 0)
  for (const quiz of quizzes) counts[clampQuizRank(quiz.minRank)] += 1
  return counts
}

/** Темы ранга одной строкой: «Золото: циклы, переменные, …». */
export function quizRankTopics(rank: number): string {
  const r = clampQuizRank(rank)
  return `${rankNames[r]}: ${QUIZ_RANK_TOPICS[r] ?? ""}`
}

/** Кому виден квиз: «Все ранги» или «От ранга Серебро и выше». */
export function quizRankLabel(minRank: number): string {
  const rank = clampQuizRank(minRank)
  return rank === 0 ? "Все ранги" : `От ранга ${rankNames[rank]} и выше`
}

export function clampQuizPoints(value: unknown): number {
  const n = Math.round(Number(value))
  if (!Number.isFinite(n)) return QUIZ_POINTS_DEFAULT
  return Math.min(QUIZ_POINTS_MAX, Math.max(QUIZ_POINTS_MIN, n))
}

export function parseTeacherQuizzes(raw: unknown): TeacherQuiz[] {
  const list: TeacherQuiz[] = []
  for (const item of Array.isArray(raw) ? raw : []) {
    const q = obj(item)
    if (typeof q.id !== "string") continue
    const questions: TeacherQuestion[] = []
    for (const entry of Array.isArray(q.questions) ? q.questions : []) {
      const qq = obj(entry)
      const options = strings(qq.options)
      if (typeof qq.id !== "string" || options.length < QUIZ_OPTIONS_MIN) continue
      questions.push({
        id: qq.id,
        prompt: text(qq.prompt),
        options,
        correct: text(qq.correct),
        explanation: text(qq.explanation).trim() ? text(qq.explanation) : null,
        points: clampQuizPoints(qq.points),
        answered: count(qq.answered),
        answeredRight: count(qq.answered_right),
      })
    }
    list.push({
      id: q.id,
      title: text(q.title) || "Без названия",
      isOpen: q.is_open === true,
      minRank: clampQuizRank(q.min_rank),
      updatedAt: text(q.updated_at),
      studentsAnswered: count(q.students_answered),
      questions,
    })
  }
  return list
}

export function parseStudentTeacherQuiz(raw: unknown): StudentTeacherQuiz | null {
  const data = obj(raw)
  const head = obj(data.quiz)
  if (typeof head.id !== "string") return null
  const title = text(head.title) || "Квиз"
  const questions: KnowledgeQuiz["questions"] = []
  for (const entry of Array.isArray(data.questions) ? data.questions : []) {
    const qq = obj(entry)
    const options = strings(qq.options)
    if (typeof qq.id !== "string" || typeof qq.prompt !== "string" || options.length < QUIZ_OPTIONS_MIN) continue
    questions.push({
      id: qq.id,
      concept: text(qq.title) || title,
      rank: 0,
      prompt: qq.prompt,
      options,
      // При повторении очков меньше, чем в квизе (может быть и 0), поэтому без clampQuizPoints.
      points: Math.max(0, Math.min(QUIZ_POINTS_MAX, Math.trunc(Number(qq.points)) || 0)),
      review: qq.review === true,
      source: "teacher",
    })
  }
  if (questions.length === 0) return null
  return {
    id: head.id,
    title,
    teacher: text(head.teacher),
    quiz: { questions, questionsLeft: questions.length, todayPoints: 0 },
  }
}

export function emptyQuestionDraft(): QuestionDraft {
  return { prompt: "", options: ["", "", "", ""], correctIndex: 0, explanation: "", points: QUIZ_POINTS_DEFAULT }
}

export function draftFromQuestion(question: TeacherQuestion): QuestionDraft {
  const index = question.options.indexOf(question.correct)
  return {
    prompt: question.prompt,
    options: [...question.options],
    correctIndex: index >= 0 ? index : 0,
    explanation: question.explanation ?? "",
    points: question.points,
  }
}

/**
 * Проверяет черновик вопроса так же, как база, и возвращает готовые к отправке значения или текст ошибки.
 * Пустые варианты отбрасываются; верный вариант не может быть пустым.
 */
export function validateQuestionDraft(
  draft: QuestionDraft
): { ok: true; prompt: string; options: string[]; correct: string; explanation: string | null; points: number } | { ok: false; error: string } {
  const prompt = draft.prompt.trim()
  if (!prompt) return { ok: false, error: "Напишите вопрос." }
  if (prompt.length > QUIZ_PROMPT_MAX) return { ok: false, error: `Вопрос длиннее ${QUIZ_PROMPT_MAX} знаков. Сократите его.` }
  const correct = (draft.options[draft.correctIndex] ?? "").trim()
  if (!correct) return { ok: false, error: "Отметьте верный ответ и заполните его." }
  const options: string[] = []
  for (const raw of draft.options) {
    const option = raw.trim()
    if (!option) continue
    if (option.length > QUIZ_OPTION_MAX) return { ok: false, error: `Ответ длиннее ${QUIZ_OPTION_MAX} знаков. Сократите его.` }
    if (options.includes(option)) return { ok: false, error: "Два одинаковых ответа. Сделайте их разными." }
    options.push(option)
  }
  if (options.length < QUIZ_OPTIONS_MIN) return { ok: false, error: "Нужно хотя бы два ответа." }
  if (options.length > QUIZ_OPTIONS_MAX) return { ok: false, error: `Не больше ${QUIZ_OPTIONS_MAX} ответов.` }
  const explanation = draft.explanation.trim()
  if (explanation.length > QUIZ_EXPLANATION_MAX) return { ok: false, error: `Пояснение длиннее ${QUIZ_EXPLANATION_MAX} знаков.` }
  const points = Math.round(Number(draft.points))
  if (!Number.isFinite(points) || points < QUIZ_POINTS_MIN || points > QUIZ_POINTS_MAX) {
    return { ok: false, error: `Очки — от ${QUIZ_POINTS_MIN} до ${QUIZ_POINTS_MAX}.` }
  }
  return { ok: true, prompt, options, correct, explanation: explanation || null, points }
}

export function quizTotalPoints(quiz: Pick<TeacherQuiz, "questions">): number {
  return quiz.questions.reduce((sum, q) => sum + q.points, 0)
}

/** Короткая подпись числа вопросов: «1 вопрос», «3 вопроса», «5 вопросов». */
export function questionsLabel(n: number): string {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return `${n} вопрос`
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${n} вопроса`
  return `${n} вопросов`
}

/** Ошибка базы понятными словами. */
export function quizErrorText(error: unknown): string {
  const message = String(obj(error).message ?? error ?? "")
  if (message.includes("quiz has no questions")) return "Сначала добавьте хотя бы один вопрос."
  if (message.includes("invalid rank")) return "Такого ранга нет. Выберите ранг из списка."
  if (message.includes("duplicate option")) return "Два одинаковых ответа. Сделайте их разными."
  if (message.includes("active school subscription required")) return "Квизы доступны преподавателям школы с подпиской Plus или Pro."
  if (message.includes("not found")) return "Квиз или вопрос не найден. Обновите страницу."
  if (message.includes("Could not find the function") || message.includes("does not exist")) {
    return "В базе ещё нет квизов. Нужна миграция teacher_quizzes."
  }
  return "Не получилось сохранить. Проверьте сеть и попробуйте ещё раз."
}
