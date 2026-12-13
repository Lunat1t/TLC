"use client"

import { useEffect, useState } from "react"
import { Lightbulb, Pencil } from "lucide-react"
import { rankNames } from "@/lib/student-level"
import { quizErrorText } from "@/lib/teacher-quizzes"
import { loadKnowledgeBank, saveKnowledgeBankQuestion, type BankQuestion } from "@/lib/teacher-quizzes-client"
import { QuestionEditor, type ValidQuestion } from "./question-editor"

/**
 * Вопросы теста «Знание» (80 штук, по 10 на ранг) для администратора: можно поправить текст, ответы и очки.
 * Правка сразу меняется у всех учеников. Рисунок вопроса остаётся прежним.
 */
export function KnowledgeBankEditor() {
  const [questions, setQuestions] = useState<BankQuestion[] | null>(null)
  const [error, setError] = useState("")
  const [editingId, setEditingId] = useState<string | null>(null)
  const [opened, setOpened] = useState(false)

  async function reload() {
    setError("")
    try {
      setQuestions(await loadKnowledgeBank())
    } catch (caught) {
      setError(quizErrorText(caught))
    }
  }

  useEffect(() => {
    if (opened && questions === null) void reload()
  }, [opened, questions])

  async function save(question: BankQuestion, valid: ValidQuestion) {
    await saveKnowledgeBankQuestion({ id: question.id, prompt: valid.prompt, options: valid.options, correct: valid.correct, points: valid.points })
    setEditingId(null)
    await reload()
  }

  return (
    <details className="tq-topics" onToggle={(event) => setOpened((event.target as HTMLDetailsElement).open)}>
      <summary><Lightbulb size={18} aria-hidden="true" /> Вопросы теста «Знание»</summary>
      <p className="tq-lead">Правка меняет вопрос у всех учеников сразу.</p>
      {error && <p className="tq-error" role="alert">{error}</p>}
      {opened && questions === null && !error && <p role="status">Загружаем вопросы…</p>}
      {questions && rankNames.map((name, rank) => (
        <section key={name} aria-label={name}>
          <h3>{name}</h3>
          <ul className="tq-list">
            {questions.filter((q) => q.rank === rank).map((q, i) => (
              <li key={q.id}>
                {editingId === q.id ? (
                  <QuestionEditor
                    hideExplanation
                    number={i + 1}
                    initial={{ prompt: q.prompt, options: [...q.options], correctIndex: Math.max(0, q.options.indexOf(q.correct)), explanation: "", points: q.points }}
                    onSave={(valid) => save(q, valid)}
                    onCancel={() => setEditingId(null)}
                  />
                ) : (
                  <button type="button" className="tq-card" onClick={() => setEditingId(q.id)}>
                    <span className="tq-card-title"><strong>{q.prompt}</strong></span>
                    <span className="tq-card-meta">
                      <span>Верно: {q.correct}</span>
                      <span><Lightbulb size={16} aria-hidden="true" /> {q.points}</span>
                      {q.hasVisual && <span>с рисунком</span>}
                      <span><Pencil size={16} aria-hidden="true" /> Править</span>
                    </span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </details>
  )
}
