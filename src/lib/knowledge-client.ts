import { createClient } from "@/utils/supabase/client"
import { parseKnowledgeAnswer, parseKnowledgeQuiz, type KnowledgeAnswer, type KnowledgeQuiz } from "@/lib/knowledge"

/** Очки «Знания» ученика. Нет функции в базе или сбой сети: считаем, что очков нет. */
export async function loadKnowledgePoints(): Promise<number> {
  try {
    const { data, error } = await createClient().rpc("tlc_knowledge_points")
    if (error) return 0
    const points = Number(data)
    return Number.isFinite(points) ? Math.max(0, Math.trunc(points)) : 0
  } catch {
    return 0
  }
}

export async function loadKnowledgeQuiz(rank: number): Promise<KnowledgeQuiz> {
  const { data, error } = await createClient().rpc("tlc_knowledge_quiz", { p_rank: rank })
  if (error) throw error
  return parseKnowledgeQuiz(data)
}

export async function sendKnowledgeAnswer(questionId: string, choice: string): Promise<KnowledgeAnswer> {
  const { data, error } = await createClient().rpc("tlc_knowledge_answer", { p_question: questionId, p_choice: choice })
  if (error) throw error
  return parseKnowledgeAnswer(data)
}
