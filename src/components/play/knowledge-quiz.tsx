"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ArrowRight, Check, GraduationCap, Lightbulb, Star, Volume2, X } from "lucide-react"
import { RankIcon } from "@/components/roadmap/rank-icon"
import {
  KNOWLEDGE_OPTION_LETTERS,
  knowledgeVerdict,
  splitPrompt,
  type KnowledgeAnswer,
  type KnowledgeQuiz,
} from "@/lib/knowledge"
import { KNOWLEDGE_VISUAL_ALT, knowledgeVisualSrc } from "@/lib/knowledge-visual"
import { rankNames } from "@/lib/student-level"
import "./knowledge-quiz.css"

type Outcome = "right" | "wrong"

export interface KnowledgeQuizResult {
  correct: number
  total: number
  points: number
  totalPoints: number
}

/**
 * Тест «Знание» в начале урока: по одному вопросу на экране, крупные ответы, сразу видно верно или нет,
 * в конце звёзды и очки. Сама проверка ответа идёт в базе (`onAnswer`), здесь только показ.
 */
export function KnowledgeQuizView({
  quiz,
  onAnswer,
  onFinish,
  onSkip,
  title,
}: {
  quiz: KnowledgeQuiz
  /** Название квиза преподавателя: показывается вверху вместо счёта «Знания» за сегодня. */
  title?: string
  onAnswer: (questionId: string, choice: string) => Promise<KnowledgeAnswer>
  onFinish: (result: KnowledgeQuizResult) => void
  onSkip: () => void
}) {
  const questions = quiz.questions
  const [index, setIndex] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const [answer, setAnswer] = useState<KnowledgeAnswer | null>(null)
  const [outcomes, setOutcomes] = useState<Outcome[]>([])
  const [gained, setGained] = useState(0)
  const [totalPoints, setTotalPoints] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [finished, setFinished] = useState(false)
  const nextRef = useRef<HTMLButtonElement>(null)
  const [canSpeak, setCanSpeak] = useState(false)
  const [speaking, setSpeaking] = useState(false)

  const question = questions[index]
  const correctCount = outcomes.filter((o) => o === "right").length
  const today = quiz.todayPoints + gained

  const choose = useCallback(
    async (option: string) => {
      if (!question || busy || answer) return
      setSelected(option)
      setBusy(true)
      setError("")
      try {
        const result = await onAnswer(question.id, option)
        setAnswer(result)
        setOutcomes((list) => [...list, result.correct ? "right" : "wrong"])
        setGained((value) => value + result.points)
        setTotalPoints(result.totalPoints)
      } catch {
        setSelected(null)
        setError("Не удалось проверить ответ. Проверь сеть и нажми на ответ ещё раз.")
      } finally {
        setBusy(false)
      }
    },
    [answer, busy, onAnswer, question]
  )

  const next = useCallback(() => {
    if (index + 1 >= questions.length) {
      setFinished(true)
      return
    }
    setIndex((value) => value + 1)
    setSelected(null)
    setAnswer(null)
  }, [index, questions.length])

  // Цифры 1–4 выбирают ответ, Enter и пробел идут дальше.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (finished || !question) return
      if (answer) {
        if (event.key === "Enter") {
          event.preventDefault()
          next()
        }
        return
      }
      const number = Number(event.key)
      if (Number.isInteger(number) && number >= 1 && number <= question.options.length) void choose(question.options[number - 1])
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [answer, choose, finished, next, question])

  useEffect(() => {
    if (answer) nextRef.current?.focus()
  }, [answer])

  const prompt = useMemo(() => (question ? splitPrompt(question.prompt) : null), [question])
  // Читать вслух: для малышей, которые ещё плохо читают. Голос встроен в браузер, интернет и ключи не нужны.
  useEffect(() => {
    setCanSpeak(typeof window !== "undefined" && "speechSynthesis" in window)
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel()
    }
  }, [])

  useEffect(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel()
    setSpeaking(false)
  }, [index])

  function speak() {
    if (!question || typeof window === "undefined" || !("speechSynthesis" in window)) return
    const synth = window.speechSynthesis
    if (speaking) {
      synth.cancel()
      setSpeaking(false)
      return
    }
    synth.cancel()
    const text = `${question.prompt}. ${question.options.map((option, i) => `${KNOWLEDGE_OPTION_LETTERS[i]}. ${option}.`).join(" ")}`
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = "ru-RU"
    utterance.rate = 0.85
    utterance.onend = () => setSpeaking(false)
    utterance.onerror = () => setSpeaking(false)
    setSpeaking(true)
    synth.speak(utterance)
  }

  const verdict = useMemo(() => knowledgeVerdict(correctCount, questions.length), [correctCount, questions.length])

  if (finished) {
    return (
      <section className="kq kq-done" aria-live="polite">
        <div className="kq-hero"><Lightbulb size={44} aria-hidden="true" /></div>
        <h2>{verdict.title}</h2>
        <ul className="kq-stars" aria-label={`Верно ${correctCount} из ${questions.length}`}>
          {questions.map((item, i) => (
            <li key={item.id} className={outcomes[i] === "right" ? "is-on" : ""} style={{ animationDelay: `${i * 140}ms` }}>
              <Star size={40} aria-hidden="true" />
            </li>
          ))}
        </ul>
        <p className="kq-score">Верно {correctCount} из {questions.length}</p>
        <p className="kq-gain">
          <Lightbulb size={20} aria-hidden="true" />
          {gained > 0 ? `+${gained} Знание` : "Очков за этот тест нет"}
          {totalPoints > 0 && <small>Всего знания: {totalPoints}</small>}
        </p>
        {verdict.hint && <p className="kq-hint">{verdict.hint}</p>}
        <button type="button" className="kq-next" autoFocus onClick={() => onFinish({ correct: correctCount, total: questions.length, points: gained, totalPoints })}>
          К колоде <ArrowRight size={22} aria-hidden="true" />
        </button>
      </section>
    )
  }

  if (!question) return null

  return (
    <section className="kq" aria-labelledby="kq-prompt">
      <header className="kq-top">
        {title ? (
          <p className="kq-know kq-know-quiz"><GraduationCap size={20} aria-hidden="true" /> {title}</p>
        ) : (
          <p className="kq-know"><Lightbulb size={20} aria-hidden="true" /> Знание <b>{today}</b><span>сегодня</span></p>
        )}
        <ol className="kq-steps" aria-label={`Вопрос ${index + 1} из ${questions.length}`}>
          {questions.map((item, i) => (
            <li key={item.id} className={i < outcomes.length ? `is-${outcomes[i]}` : i === index ? "is-now" : ""} />
          ))}
        </ol>
        <button type="button" className="kq-skip" onClick={onSkip}>Пропустить</button>
      </header>

      <article
        key={question.id}
        className="kq-card"
        data-source={question.source}
        style={{ "--kq-rank": question.source === "teacher" ? "var(--bs-deep)" : `var(--rank-${question.rank})` } as React.CSSProperties}
      >
        <span className="kq-badge" aria-hidden="true">
          {question.source === "teacher" ? <GraduationCap size={40} /> : <RankIcon index={question.rank} size={44} />}
        </span>
        <p className="kq-concept">
          {question.source === "teacher" ? "Вопрос учителя" : question.concept}
          {question.review && <span className="kq-review">Повторение</span>}
          {question.source !== "teacher" && <small>{rankNames[question.rank]}</small>}
        </p>
        <span className="kq-worth" title="Очков за верный ответ"><Lightbulb size={18} aria-hidden="true" /> +{question.points}</span>
        <h2 id="kq-prompt" className="kq-prompt">
          {prompt?.context && <span className="kq-context">{prompt.context}</span>}
          <span className="kq-ask">{prompt?.ask}</span>
        </h2>
        {canSpeak && (
          <button type="button" className="kq-speak" aria-pressed={speaking} onClick={speak}>
            <Volume2 size={20} aria-hidden="true" /> {speaking ? "Остановить" : "Прочитать вслух"}
          </button>
        )}
        {question.visual && (
          <img className="kq-visual" src={knowledgeVisualSrc(question.visual)} alt={KNOWLEDGE_VISUAL_ALT[question.visual.kind]} />
        )}

        <div className="kq-options" role="group" aria-label="Варианты ответа">
          {question.options.map((option, i) => {
            let state = "idle"
            if (answer) {
              if (option === answer.correctAnswer) state = "right"
              else if (option === selected) state = "wrong"
              else state = "dim"
            } else if (option === selected) state = "pending"
            return (
              <button
                key={option}
                type="button"
                className="kq-option"
                data-state={state}
                disabled={Boolean(answer) || busy}
                aria-pressed={option === selected}
                onClick={() => void choose(option)}
              >
                <span className="kq-letter" aria-hidden="true">{KNOWLEDGE_OPTION_LETTERS[i]}</span>
                <span className="kq-text">{option}</span>
                {state === "right" && <Check className="kq-mark" size={26} aria-label="Верно" />}
                {state === "wrong" && <X className="kq-mark" size={26} aria-label="Неверно" />}
              </button>
            )
          })}
        </div>

        {error && <p className="kq-error" role="alert">{error}</p>}

        {answer && (
          <footer className="kq-feedback" data-ok={answer.correct} role="status">
            <div>
              <strong>{answer.correct ? "Верно!" : "Не совсем"}</strong>
              {!answer.correct && <span>Правильный ответ: {answer.correctAnswer}</span>}
              {answer.explanation && <span>{answer.explanation}</span>}
            </div>
            {answer.points > 0 && <span className="kq-plus"><Lightbulb size={18} aria-hidden="true" /> +{answer.points}</span>}
            <button ref={nextRef} type="button" className="kq-next" onClick={next}>
              {index + 1 >= questions.length ? "Готово" : "Дальше"} <ArrowRight size={22} aria-hidden="true" />
            </button>
          </footer>
        )}
      </article>
    </section>
  )
}
