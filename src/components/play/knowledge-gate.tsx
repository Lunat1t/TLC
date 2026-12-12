"use client"

import { useEffect, useState, type ReactNode } from "react"
import { useAccess } from "@/components/auth/access-provider"
import { KnowledgeQuizView } from "./knowledge-quiz"
import { loadKnowledgeQuiz, sendKnowledgeAnswer } from "@/lib/knowledge-client"
import { KNOWLEDGE_PASS_MINUTES, type KnowledgeQuiz } from "@/lib/knowledge"
import { computeRibbon } from "@/lib/rank-scale"
import { loadKnowledgePoints } from "@/lib/knowledge-client"
import { parseRoadmapStatePayload } from "@/lib/roadmap-client"
import { createClient } from "@/utils/supabase/client"

type Phase = "checking" | "quiz" | "pass"

function passKey(userId: string): string {
  return `tlc:knowledge-pass:${userId}`
}

function recentlyPassed(userId: string): boolean {
  try {
    const at = Number(window.sessionStorage.getItem(passKey(userId)))
    return Number.isFinite(at) && at > 0 && Date.now() - at < KNOWLEDGE_PASS_MINUTES * 60_000
  } catch {
    return false
  }
}

function markPassed(userId: string) {
  try {
    window.sessionStorage.setItem(passKey(userId), String(Date.now()))
  } catch {
    // Память вкладки недоступна: тест просто может показаться ещё раз.
  }
}

/**
 * Тест «Знание» в начале урока ученика. Вопросы подбирает база по рангу и по срокам повторения.
 * Нет вопросов, сбой или не ученик: страница открывается сразу. Тест можно пропустить.
 */
export function KnowledgeGate({ children }: { children: ReactNode }) {
  const { userId, role, ready, canAccessLearning } = useAccess()
  const [phase, setPhase] = useState<Phase>("checking")
  const [quiz, setQuiz] = useState<KnowledgeQuiz | null>(null)

  useEffect(() => {
    if (!ready) return
    if (!userId || role !== "student" || !canAccessLearning || recentlyPassed(userId)) {
      setPhase("pass")
      return
    }
    let alive = true
    void (async () => {
      try {
        const { data, error } = await createClient().rpc("tlc_roadmap_state")
        if (error) throw error
        const payload = parseRoadmapStatePayload(data)
        const knowledge = await loadKnowledgePoints()
        const rank = computeRibbon(payload.cards, payload.progress, payload.savedRanks, knowledge).rank
        const loaded = await loadKnowledgeQuiz(rank)
        if (!alive) return
        if (loaded.questions.length === 0) {
          markPassed(userId)
          setPhase("pass")
          return
        }
        setQuiz(loaded)
        setPhase("quiz")
      } catch {
        if (alive) setPhase("pass")
      }
    })()
    return () => {
      alive = false
    }
  }, [ready, userId, role, canAccessLearning])

  function finish() {
    if (userId) markPassed(userId)
    setPhase("pass")
  }

  if (phase === "checking") return <main className="deck-page"><p className="deck-note" role="status">Готовим урок…</p></main>
  if (phase === "quiz" && quiz) {
    return (
      <main className="deck-page">
        <KnowledgeQuizView quiz={quiz} onAnswer={sendKnowledgeAnswer} onFinish={finish} onSkip={finish} />
      </main>
    )
  }
  return <>{children}</>
}
