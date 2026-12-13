import { parseKnowledgeVisual, type KnowledgeVisual } from "./knowledge-visual.ts"

/**
 * «Знание»: тест в начале урока. Вопросы и проверка ответов лежат в базе (правильный ответ клиент
 * не получает), здесь только разбор ответов функций `tlc_knowledge_*` и общие правила.
 */
/** Сколько вопросов в сутки приносят очки: четыре в тесте урока. Очки у каждого вопроса свои, чем сложнее, тем больше. */
export const KNOWLEDGE_DAILY_QUESTIONS = 4
/** Сколько минут после теста урок идёт без нового теста. */
export const KNOWLEDGE_PASS_MINUTES = 90
export const KNOWLEDGE_OPTION_LETTERS = ["А", "Б", "В", "Г", "Д", "Е"] as const

export interface KnowledgeQuestion {
  id: string
  concept: string
  /** Ранг, к которому относится понятие (0 — Железо). */
  rank: number
  prompt: string
  options: string[]
  /** Сколько очков «Знания» даёт верный ответ. */
  points: number
  /** Рисунок-подсказка к вопросу (передача, рычаг, датчик…): он показан над вариантами ответа. */
  visual?: KnowledgeVisual
  /** Вопрос уже задавался раньше и пришёл срок повторить его. */
  review: boolean
  /** Вопрос из квиза преподавателя, а не из теста «Знание»: без ранга и дневного счёта. */
  source?: "teacher"
}

export interface KnowledgeQuiz {
  questions: KnowledgeQuestion[]
  /** Сколько вопросов ещё принесут очки сегодня. */
  questionsLeft: number
  todayPoints: number
}

export interface KnowledgeAnswer {
  correct: boolean
  correctAnswer: string
  explanation: string | null
  points: number
  todayPoints: number
  totalPoints: number
}

function obj(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {}
}

function count(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0
}

export function parseKnowledgeQuiz(raw: unknown): KnowledgeQuiz {
  const data = obj(raw)
  const questions: KnowledgeQuestion[] = []
  for (const item of Array.isArray(data.questions) ? data.questions : []) {
    const q = obj(item)
    const options = Array.isArray(q.options) ? q.options.filter((o): o is string => typeof o === "string") : []
    if (typeof q.id !== "string" || typeof q.prompt !== "string" || options.length < 2) continue
    const visual = parseKnowledgeVisual(q.visual)
    questions.push({
      id: q.id,
      concept: typeof q.concept === "string" ? q.concept : "",
      rank: Math.min(7, count(q.rank)),
      prompt: q.prompt,
      options,
      points: Math.max(1, count(q.points)),
      ...(visual ? { visual } : {}),
      review: q.review === true,
    })
  }
  return { questions, questionsLeft: count(data.questionsLeft), todayPoints: count(data.todayPoints) }
}

export function parseKnowledgeAnswer(raw: unknown): KnowledgeAnswer {
  const data = obj(raw)
  return {
    correct: data.correct === true,
    correctAnswer: typeof data.correctAnswer === "string" ? data.correctAnswer : "",
    explanation: typeof data.explanation === "string" && data.explanation.trim() ? data.explanation : null,
    points: count(data.points),
    todayPoints: count(data.todayPoints),
    totalPoints: count(data.totalPoints),
  }
}

/**
 * Делит вопрос на условие и сам вопрос: «Робот едет прямо, но уходит влево. Какое колесо медленнее?»
 * даёт условие «Робот едет прямо, но уходит влево.» и вопрос «Какое колесо медленнее?».
 * Так условие читается спокойно, а сам вопрос выделяется крупно.
 */
export function splitPrompt(prompt: string): { context: string; ask: string } {
  const text = prompt.trim()
  const match = text.match(/^(.*[.!»])\s+([^.!?]*\?)$/s)
  if (!match) return { context: "", ask: text }
  return { context: match[1].trim(), ask: match[2].trim() }
}

/** Слова под итогом теста по доле верных ответов. */
export function knowledgeVerdict(correct: number, total: number): { title: string; hint: string } {
  if (total <= 0) return { title: "Разминка пройдена", hint: "" }
  const share = correct / total
  if (share === 1) return { title: "Отлично!", hint: "Все ответы верные. Можно собирать." }
  if (share >= 0.5) return { title: "Хорошо!", hint: "Неверные вопросы вернутся позже, чтобы закрепить." }
  return { title: "Есть что повторить", hint: "Эти вопросы вернутся скоро. Посмотри ответы, пока собираешь." }
}
