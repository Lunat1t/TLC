"use client"

import { useEffect, useState, type ReactNode } from "react"
import { useAccess } from "@/components/auth/access-provider"
import { KnowledgeQuizView } from "./knowledge-quiz"
import { loadKnowledgeQuiz, sendKnowledgeAnswer } from "@/lib/knowledge-client"
import { KNOWLEDGE_PASS_MINUTES, type KnowledgeQuiz } from "@/lib/knowledge"
import { computeRibbon } from "@/lib/rank-scale"
import { loadKnowledgePoints } from "@/lib/knowledge-client"
import { loadMyTeacherQuiz, sendTeacherQuizAnswer } from "@/lib/teacher-quizzes-client"
import type { StudentTeacherQuiz } from "@/lib/teacher-quizzes"
import { parseRoadmapStatePayload } from "@/lib/roadmap-client"
import { createClient } from "@/utils/supabase/client"

type Phase = "checking" | "teacher" | "quiz" | "pass"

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

function skipKey(userId: string, quizId: string): string {
  return `tlc:teacher-quiz-skip:${userId}:${quizId}`
}

function skippedTeacherQuiz(userId: string, quizId: string): boolean {
  try {
    return window.sessionStorage.getItem(skipKey(userId, quizId)) === "1"
  } catch {
    return false
  }
}

function markTeacherQuizSkipped(userId: string, quizId: string) {
  try {
    window.sessionStorage.setItem(skipKey(userId, quizId), "1")
  } catch {
    // Память вкладки недоступна: квиз может показаться ещё раз.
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
 * Если преподаватель открыл квиз и в нём есть вопросы без ответа, вместо теста идёт квиз (даже в первые
 * 90 минут после теста). Нет вопросов, сбой или не ученик: страница открывается сразу. Тест и квиз можно пропустить.
 */
export function KnowledgeGate({ children }: { children: ReactNode }) {
  const { userId, role, ready, canAccessLearning } = useAccess()
  const [phase, setPhase] = useState<Phase>("checking")
  const [quiz, setQuiz] = useState<KnowledgeQuiz | null>(null)
  const [teacherQuiz, setTeacherQuiz] = useState<StudentTeacherQuiz | null>(null)

  useEffect(() => {
    if (!ready) return
    if (!userId || role !== "student" || !canAccessLearning) {
      setPhase("pass")
      return
    }
    let alive = true
    void (async () => {
      const fromTeacher = await loadMyTeacherQuiz()
      if (!alive) return
      if (fromTeacher && !skippedTeacherQuiz(userId, fromTeacher.id)) {
        setTeacherQuiz(fromTeacher)
        setPhase("teacher")
        return
      }
      if (recentlyPassed(userId)) {
        setPhase("pass")
        return
      }
      try {
        const { data, error } = await createClient().rpc("tlc_roadmap_state")
        if (error) throw error
        const payload = parseRoadmapStatePayload(data)
        const knowledge = await loadKnowledgePoints()
        const rank = computeRibbon(payload.cards, payload.progress, knowledge).rank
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
  if (phase === "teacher" && teacherQuiz) {
    return (
      <main className="deck-page">
        <KnowledgeQuizView
          quiz={teacherQuiz.quiz}
          title={teacherQuiz.title}
          onAnswer={sendTeacherQuizAnswer}
          onFinish={finish}
          onSkip={() => {
            if (userId) markTeacherQuizSkipped(userId, teacherQuiz.id)
            finish()
          }}
        />
      </main>
    )
  }
  if (phase === "quiz" && quiz) {
    return (
      <main className="deck-page">
        <KnowledgeQuizView quiz={quiz} onAnswer={sendKnowledgeAnswer} onFinish={finish} onSkip={finish} />
      </main>
    )
  }
  return <>{children}</>
}
