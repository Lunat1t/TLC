"use client"

import { useEffect, useRef, useState } from "react"
import { Check, Lightbulb, Minus, Plus, Trash2 } from "lucide-react"
import { KNOWLEDGE_OPTION_LETTERS } from "@/lib/knowledge"
import {
  QUIZ_EXPLANATION_MAX,
  QUIZ_OPTION_MAX,
  QUIZ_OPTIONS_MAX,
  QUIZ_OPTIONS_MIN,
  QUIZ_POINTS_MAX,
  QUIZ_POINTS_MIN,
  QUIZ_PROMPT_MAX,
  clampQuizPoints,
  validateQuestionDraft,
  type QuestionDraft,
} from "@/lib/teacher-quizzes"

export type ValidQuestion = Extract<ReturnType<typeof validateQuestionDraft>, { ok: true }>

/**
 * Карточка правки вопроса: текст, от двух до шести ответов (верный отмечается кружком слева),
 * очки от 1 до 10 и пояснение после ответа. Проверка та же, что в базе.
 */
export function QuestionEditor({
  initial,
  number,
  onSave,
  onCancel,
  hideExplanation = false,
}: {
  initial: QuestionDraft
  number: number
  onSave: (question: ValidQuestion) => Promise<void>
  onCancel: () => void
  /** Без поля пояснения (у вопросов теста «Знание» его нет). */
  hideExplanation?: boolean
}) {
  const [draft, setDraft] = useState<QuestionDraft>(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const promptRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    promptRef.current?.focus()
  }, [])

  function patch(next: Partial<QuestionDraft>) {
    setDraft((current) => ({ ...current, ...next }))
    setError("")
  }

  function setOption(index: number, value: string) {
    patch({ options: draft.options.map((option, i) => (i === index ? value : option)) })
  }

  function removeOption(index: number) {
    if (draft.options.length <= QUIZ_OPTIONS_MIN) return
    const options = draft.options.filter((_, i) => i !== index)
    const correctIndex =
      index === draft.correctIndex ? 0 : index < draft.correctIndex ? draft.correctIndex - 1 : draft.correctIndex
    patch({ options, correctIndex })
  }

  async function save() {
    if (busy) return
    const checked = validateQuestionDraft(draft)
    if (!checked.ok) {
      setError(checked.error)
      return
    }
    setBusy(true)
    try {
      await onSave(checked)
    } catch (caught) {
      setError(caught instanceof Error && caught.message ? caught.message : "Не получилось сохранить. Попробуйте ещё раз.")
      setBusy(false)
    }
  }

  return (
    <form
      className="tq-editor"
      aria-label={`Вопрос ${number}`}
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !busy) onCancel()
      }}
    >
      <label className="tq-field">
        <span>Вопрос {number}</span>
        <textarea
          ref={promptRef}
          rows={2}
          maxLength={QUIZ_PROMPT_MAX}
          value={draft.prompt}
          placeholder="Например: Две сцепленные шестерёнки вращаются…"
          onChange={(event) => patch({ prompt: event.target.value })}
        />
      </label>

      <fieldset className="tq-options">
        <legend>Ответы. Кружком отметьте верный</legend>
        {draft.options.map((option, i) => (
          <div key={i} className="tq-option-row" data-correct={i === draft.correctIndex}>
            <button
              type="button"
              className="tq-correct"
              aria-pressed={i === draft.correctIndex}
              aria-label={`Ответ ${KNOWLEDGE_OPTION_LETTERS[i]} верный`}
              onClick={() => patch({ correctIndex: i })}
            >
              {i === draft.correctIndex ? <Check size={20} aria-hidden="true" /> : KNOWLEDGE_OPTION_LETTERS[i]}
            </button>
            <input
              value={option}
              maxLength={QUIZ_OPTION_MAX}
              placeholder={i === draft.correctIndex ? "Верный ответ" : "Неверный ответ"}
              aria-label={`Ответ ${KNOWLEDGE_OPTION_LETTERS[i]}`}
              onChange={(event) => setOption(i, event.target.value)}
            />
            <button
              type="button"
              className="tq-icon-btn"
              aria-label={`Убрать ответ ${KNOWLEDGE_OPTION_LETTERS[i]}`}
              disabled={draft.options.length <= QUIZ_OPTIONS_MIN}
              onClick={() => removeOption(i)}
            >
              <Trash2 size={18} aria-hidden="true" />
            </button>
          </div>
        ))}
        {draft.options.length < QUIZ_OPTIONS_MAX && (
          <button type="button" className="tq-link" onClick={() => patch({ options: [...draft.options, ""] })}>
            <Plus size={16} aria-hidden="true" /> Ещё ответ
          </button>
        )}
      </fieldset>

      <div className="tq-points-row">
        <span className="tq-points-label"><Lightbulb size={20} aria-hidden="true" /> Очки за верный ответ</span>
        <div className="tq-stepper" role="group" aria-label="Очки за верный ответ">
          <button
            type="button"
            className="tq-icon-btn"
            aria-label="Меньше очков"
            disabled={draft.points <= QUIZ_POINTS_MIN}
            onClick={() => patch({ points: clampQuizPoints(draft.points - 1) })}
          >
            <Minus size={18} aria-hidden="true" />
          </button>
          <input
            type="number"
            inputMode="numeric"
            min={QUIZ_POINTS_MIN}
            max={QUIZ_POINTS_MAX}
            value={draft.points}
            aria-label="Очки"
            onChange={(event) => patch({ points: clampQuizPoints(event.target.value) })}
          />
          <button
            type="button"
            className="tq-icon-btn"
            aria-label="Больше очков"
            disabled={draft.points >= QUIZ_POINTS_MAX}
            onClick={() => patch({ points: clampQuizPoints(draft.points + 1) })}
          >
            <Plus size={18} aria-hidden="true" />
          </button>
        </div>
      </div>

      {!hideExplanation && (
      <label className="tq-field">
        <span>Пояснение после ответа (можно не писать)</span>
        <input
          maxLength={QUIZ_EXPLANATION_MAX}
          value={draft.explanation}
          placeholder="Почему этот ответ верный"
          onChange={(event) => patch({ explanation: event.target.value })}
        />
      </label>
      )}

      {error && <p className="tq-error" role="alert">{error}</p>}

      <div className="tq-actions">
        <button type="submit" className="tq-btn tq-btn-main" disabled={busy}>
          {busy ? "Сохраняем…" : "Сохранить вопрос"}
        </button>
        <button type="button" className="tq-btn" disabled={busy} onClick={onCancel}>Отмена</button>
      </div>
    </form>
  )
}
