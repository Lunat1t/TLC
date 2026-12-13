import { createClient } from "@/utils/supabase/client"
import { parseKnowledgeAnswer, type KnowledgeAnswer } from "@/lib/knowledge"
import {
  parseStudentTeacherQuiz,
  parseTeacherQuizzes,
  type StudentTeacherQuiz,
  type TeacherQuiz,
} from "@/lib/teacher-quizzes"

/** Клиент с одним методом rpc: так функции можно проверить в тестах без Supabase. */
export interface QuizRpcClient {
  rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>
}

function client(given?: QuizRpcClient): QuizRpcClient {
  return given ?? (createClient() as unknown as QuizRpcClient)
}

async function call(fn: string, args: Record<string, unknown> | undefined, given?: QuizRpcClient): Promise<unknown> {
  const { data, error } = await client(given).rpc(fn, args)
  if (error) throw error
  return data
}

export async function loadTeacherQuizzes(given?: QuizRpcClient): Promise<TeacherQuiz[]> {
  return parseTeacherQuizzes(await call("tlc_teacher_quizzes", undefined, given))
}

export async function saveTeacherQuiz(
  quiz: { id: string | null; title: string; isOpen: boolean; minRank?: number },
  given?: QuizRpcClient
): Promise<string> {
  // p_min_rank уходит только при смене ранга: без него функция оставляет ранг как был.
  const args: Record<string, unknown> = { p_quiz: quiz.id, p_title: quiz.title, p_is_open: quiz.isOpen }
  if (quiz.minRank !== undefined) args.p_min_rank = quiz.minRank
  const data = await call("tlc_teacher_quiz_save", args, given)
  return String(data)
}

export async function deleteTeacherQuiz(id: string, given?: QuizRpcClient): Promise<void> {
  await call("tlc_teacher_quiz_delete", { p_quiz: id }, given)
}

export async function saveTeacherQuestion(
  question: {
    id: string | null
    quizId: string
    prompt: string
    options: string[]
    correct: string
    explanation: string | null
    points: number
  },
  given?: QuizRpcClient
): Promise<string> {
  const data = await call(
    "tlc_teacher_question_save",
    {
      p_question: question.id,
      p_quiz: question.quizId,
      p_prompt: question.prompt,
      p_options: question.options,
      p_correct: question.correct,
      p_explanation: question.explanation,
      p_points: question.points,
    },
    given
  )
  return String(data)
}

export async function deleteTeacherQuestion(id: string, given?: QuizRpcClient): Promise<void> {
  await call("tlc_teacher_question_delete", { p_question: id }, given)
}

/** Открытый квиз преподавателя для ученика. Нет квиза, нет функции в базе или сбой: null. */
export async function loadMyTeacherQuiz(given?: QuizRpcClient): Promise<StudentTeacherQuiz | null> {
  try {
    return parseStudentTeacherQuiz(await call("tlc_teacher_quiz_for_me", undefined, given))
  } catch {
    return null
  }
}

export async function sendTeacherQuizAnswer(questionId: string, choice: string, given?: QuizRpcClient): Promise<KnowledgeAnswer> {
  return parseKnowledgeAnswer(await call("tlc_teacher_quiz_answer", { p_question: questionId, p_choice: choice }, given))
}

/** Вопрос теста «Знание» для правки администратором. */
export interface BankQuestion {
  id: string
  concept: string
  rank: number
  prompt: string
  options: string[]
  correct: string
  points: number
  hasVisual: boolean
}

export async function loadKnowledgeBank(given?: QuizRpcClient): Promise<BankQuestion[]> {
  const data = await call("tlc_knowledge_bank", undefined, given)
  if (!Array.isArray(data)) return []
  const out: BankQuestion[] = []
  for (const raw of data) {
    if (!raw || typeof raw !== "object") continue
    const r = raw as Record<string, unknown>
    if (typeof r.id !== "string" || typeof r.prompt !== "string" || typeof r.correct !== "string" || !Array.isArray(r.options)) continue
    out.push({
      id: r.id,
      concept: String(r.concept ?? ""),
      rank: Number(r.rank) || 0,
      prompt: r.prompt,
      options: r.options.filter((o): o is string => typeof o === "string"),
      correct: r.correct,
      points: Number(r.points) || 1,
      hasVisual: r.visual != null,
    })
  }
  return out
}

export async function saveKnowledgeBankQuestion(
  question: { id: string; prompt: string; options: string[]; correct: string; points: number },
  given?: QuizRpcClient
): Promise<void> {
  await call(
    "tlc_knowledge_bank_save",
    { p_question: question.id, p_prompt: question.prompt, p_options: question.options, p_correct: question.correct, p_points: question.points },
    given
  )
}
