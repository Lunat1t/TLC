"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, Award, Eye, EyeOff, GraduationCap, Lightbulb, Pencil, Plus, Trash2, Users } from "lucide-react"
import { useAccess } from "@/components/auth/access-provider"
import { SubscriptionGate } from "@/components/billing/subscription-gate"
import { RankIcon } from "@/components/roadmap/rank-icon"
import { KNOWLEDGE_OPTION_LETTERS } from "@/lib/knowledge"
import { rankNames } from "@/lib/student-level"
import {
  QUIZ_RANK_MAX,
  QUIZ_RANK_TOPICS,
  QUIZ_TITLE_MAX,
  draftFromQuestion,
  emptyQuestionDraft,
  questionsLabel,
  quizErrorText,
  quizRankCoverage,
  quizRankIdeas,
  quizRankLabel,
  quizTotalPoints,
  type TeacherQuestion,
  type TeacherQuiz,
} from "@/lib/teacher-quizzes"
import {
  deleteTeacherQuestion,
  deleteTeacherQuiz,
  loadTeacherQuizzes,
  saveTeacherQuestion,
  saveTeacherQuiz,
} from "@/lib/teacher-quizzes-client"
import { KnowledgeBankEditor } from "./knowledge-bank-editor"
import { QuestionEditor, type ValidQuestion } from "./question-editor"
import "@/components/roadmap/roadmap.css"
import "./teacher-quizzes.css"

/** Какой вопрос сейчас правится: новый в конце списка или существующий по id. */
type Editing = { kind: "new"; prompt?: string } | { kind: "edit"; id: string } | null

/**
 * Страница «Квизы» (`/teacher/quizzes`): преподаватель собирает квизы из своих вопросов, ставит очки
 * и открывает квиз ученикам. Ученик проходит открытый квиз в начале урока, очки идут в «Знание».
 */
export function TeacherQuizzes() {
  const router = useRouter()
  const { ready, userId, role, isAdmin, canManageSchool, error: accessError, refreshProfile } = useAccess()
  const allowed = Boolean(userId && (role === "teacher" || isAdmin))
  const entitled = allowed && (canManageSchool || isAdmin)

  const [quizzes, setQuizzes] = useState<TeacherQuiz[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [openId, setOpenId] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setError("")
    try {
      setQuizzes(await loadTeacherQuizzes())
    } catch (caught) {
      setError(quizErrorText(caught))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (ready && entitled) void reload()
  }, [entitled, ready, reload])

  useEffect(() => {
    if (!ready || allowed || accessError) return
    router.replace(userId ? "/dashboard" : "/login?next=/teacher/quizzes")
  }, [accessError, allowed, ready, router, userId])

  if (!ready || (!allowed && !accessError)) {
    return <main className="rm-page"><div className="rm-shell"><div className="rm-empty" role="status">Проверяем доступ…</div></div></main>
  }
  if (accessError) {
    return (
      <main className="rm-page">
        <div className="rm-shell">
          <div className="rm-empty" role="alert">
            <p>Не удалось проверить доступ.</p>
            <button type="button" className="rm-btn-primary" onClick={() => void refreshProfile()}>Повторить</button>
          </div>
        </div>
      </main>
    )
  }
  if (!entitled) {
    return (
      <main className="rm-page">
        <SubscriptionGate title="Квизы" description="Квизы для учеников доступны по подписке Plus или Pro." userId={userId} nextPath="/teacher/quizzes" />
      </main>
    )
  }

  const current = openId ? quizzes.find((quiz) => quiz.id === openId) ?? null : null

  async function createQuiz() {
    try {
      const id = await saveTeacherQuiz({ id: null, title: `Квиз ${quizzes.length + 1}`, isOpen: false })
      await reload()
      setOpenId(id)
    } catch (caught) {
      setError(quizErrorText(caught))
    }
  }

  return (
    <main className="rm-page">
      <div className="rm-shell tq-shell">
        {current ? (
          <QuizDetail key={current.id} quiz={current} quizzes={quizzes} onBack={() => setOpenId(null)} onChanged={reload} onDeleted={() => setOpenId(null)} />
        ) : (
          <>
            <div className="tq-head">
              <h1><Lightbulb size={28} aria-hidden="true" /> Квизы</h1>
              <button type="button" className="tq-btn tq-btn-main" onClick={() => void createQuiz()}>
                <Plus size={18} aria-hidden="true" /> Новый квиз
              </button>
            </div>
            <p className="tq-lead">
              В начале урока ученик получает случайные вопросы из открытых квизов своего ранга и ниже. За верный ответ он получает очки «Знания» вопроса. Пройденные вопросы раз в день приходят на повторение за 1 очко.
            </p>
            <RankTopics />
            {isAdmin && <KnowledgeBankEditor />}
            {error && (
              <div className="rm-banner is-error" role="alert">
                {error} <button type="button" className="rm-btn-secondary" onClick={() => void reload()}>Повторить</button>
              </div>
            )}
            {loading ? (
              <div className="rm-empty" role="status">Загружаем квизы…</div>
            ) : quizzes.length === 0 ? (
              !error && (
                <div className="tq-empty">
                  <GraduationCap size={40} aria-hidden="true" />
                  <p>Квизов пока нет. Создайте первый и добавьте в него вопросы.</p>
                </div>
              )
            ) : (
              <ul className="tq-list">
                {quizzes.map((quiz) => (
                  <li key={quiz.id}>
                    <button type="button" className="tq-card" onClick={() => setOpenId(quiz.id)}>
                      <span className="tq-card-title">
                        <strong>{quiz.title}</strong>
                        <span className="tq-chip" data-open={quiz.isOpen}>{quiz.isOpen ? "Открыт ученикам" : "Черновик"}</span>
                      </span>
                      <span className="tq-card-meta">
                        <span>{questionsLabel(quiz.questions.length)}</span>
                        <span><Award size={16} aria-hidden="true" /> {quizRankLabel(quiz.minRank)}</span>
                        <span><Lightbulb size={16} aria-hidden="true" /> {quizTotalPoints(quiz)}</span>
                        <span><Users size={16} aria-hidden="true" /> {quiz.studentsAnswered}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </main>
  )
}

function QuizDetail({
  quiz,
  quizzes,
  onBack,
  onChanged,
  onDeleted,
}: {
  quiz: TeacherQuiz
  quizzes: TeacherQuiz[]
  onBack: () => void
  onChanged: () => Promise<void>
  onDeleted: () => void
}) {
  const [title, setTitle] = useState(quiz.title)
  const [editing, setEditing] = useState<Editing>(quiz.questions.length === 0 ? { kind: "new" } : null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState("")
  const [error, setError] = useState("")

  useEffect(() => setTitle(quiz.title), [quiz.title])

  async function run(action: () => Promise<unknown>, done?: string): Promise<boolean> {
    setBusy(true)
    setError("")
    setNotice("")
    try {
      await action()
      await onChanged()
      if (done) setNotice(done)
      return true
    } catch (caught) {
      setError(quizErrorText(caught))
      return false
    } finally {
      setBusy(false)
    }
  }

  async function saveTitle() {
    const clean = title.trim()
    if (!clean) {
      setTitle(quiz.title)
      return
    }
    if (clean === quiz.title) return
    await run(() => saveTeacherQuiz({ id: quiz.id, title: clean, isOpen: quiz.isOpen }))
  }

  async function saveQuestion(id: string | null, question: ValidQuestion) {
    try {
      await saveTeacherQuestion({
        id,
        quizId: quiz.id,
        prompt: question.prompt,
        options: question.options,
        correct: question.correct,
        explanation: question.explanation,
        points: question.points,
      })
    } catch (caught) {
      throw new Error(quizErrorText(caught))
    }
    setEditing(null)
    await onChanged()
  }

  const total = quizTotalPoints(quiz)

  return (
    <section className="tq-detail" aria-label={`Квиз ${quiz.title}`}>
      <div className="tq-head">
        <button type="button" className="tq-btn" onClick={onBack}>
          <ArrowLeft size={18} aria-hidden="true" /> Все квизы
        </button>
        <span className="tq-head-actions">
          <button
            type="button"
            className={`tq-btn${quiz.isOpen ? "" : " tq-btn-main"}`}
            disabled={busy || quiz.questions.length === 0}
            onClick={() =>
              void run(
                () => saveTeacherQuiz({ id: quiz.id, title: quiz.title, isOpen: !quiz.isOpen }),
                quiz.isOpen ? "Квиз закрыт. Ученики его больше не видят." : "Квиз открыт. Ученики увидят его, когда начнут урок."
              )
            }
          >
            {quiz.isOpen ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            {quiz.isOpen ? "Закрыть" : "Открыть ученикам"}
          </button>
          {confirmDelete ? (
            <>
              <button type="button" className="tq-btn tq-btn-danger" disabled={busy} onClick={() => void run(() => deleteTeacherQuiz(quiz.id)).then((ok) => ok && onDeleted())}>
                Удалить квиз
              </button>
              <button type="button" className="tq-btn" onClick={() => setConfirmDelete(false)}>Отмена</button>
            </>
          ) : (
            <button type="button" className="tq-icon-btn" aria-label="Удалить квиз" title="Удалить квиз" onClick={() => setConfirmDelete(true)}>
              <Trash2 size={20} aria-hidden="true" />
            </button>
          )}
        </span>
      </div>

      {confirmDelete && (
        <p className="tq-warn" role="alert">Квиз исчезнет у вас и у учеников. Очки, которые ученики уже получили, останутся.</p>
      )}

      <label className="tq-title-field">
        <span className="tq-sr">Название квиза</span>
        <input
          value={title}
          maxLength={QUIZ_TITLE_MAX}
          onChange={(event) => setTitle(event.target.value)}
          onBlur={() => void saveTitle()}
          onKeyDown={(event) => {
            if (event.key === "Enter") (event.target as HTMLInputElement).blur()
          }}
        />
        <Pencil size={18} aria-hidden="true" />
      </label>
      <RankLadder
        minRank={quiz.minRank}
        quizzes={quizzes}
        busy={busy}
        onPick={(minRank) =>
          void run(
            () => saveTeacherQuiz({ id: quiz.id, title: quiz.title, isOpen: quiz.isOpen, minRank }),
            minRank === 0 ? "Квиз получат ученики всех рангов." : `Квиз получат ученики с рангом ${rankNames[minRank]} и выше.`
          )
        }
      />
      <QuizHint rank={quiz.minRank} onPickIdea={(prompt) => setEditing({ kind: "new", prompt })} />
      <p className="tq-summary">
        <span className="tq-chip" data-open={quiz.isOpen}>{quiz.isOpen ? "Открыт ученикам" : "Черновик"}</span>
        <span>{questionsLabel(quiz.questions.length)}</span>
        <span><Lightbulb size={16} aria-hidden="true" /> до {total} очков</span>
        <span><Users size={16} aria-hidden="true" /> Прошли: {quiz.studentsAnswered}</span>
      </p>

      {notice && <div className="rm-banner is-ok" role="status">{notice}</div>}
      {error && <div className="rm-banner is-error" role="alert">{error}</div>}

      <ol className="tq-questions">
        {quiz.questions.map((question, i) =>
          editing?.kind === "edit" && editing.id === question.id ? (
            <li key={question.id}>
              <QuestionEditor
                initial={draftFromQuestion(question)}
                number={i + 1}
                onSave={(valid) => saveQuestion(question.id, valid)}
                onCancel={() => setEditing(null)}
              />
            </li>
          ) : (
            <li key={question.id}>
              <QuestionCard
                question={question}
                number={i + 1}
                busy={busy}
                onEdit={() => setEditing({ kind: "edit", id: question.id })}
                onDelete={() => void run(() => deleteTeacherQuestion(question.id), "Вопрос удалён.")}
              />
            </li>
          )
        )}
        {editing?.kind === "new" && (
          <li>
            <QuestionEditor
              key={editing.prompt ?? "new"}
              initial={{ ...emptyQuestionDraft(), prompt: editing.prompt ?? "" }}
              number={quiz.questions.length + 1}
              onSave={(valid) => saveQuestion(null, valid)}
              onCancel={() => setEditing(null)}
            />
          </li>
        )}
      </ol>

      {editing === null && (
        <button type="button" className="tq-add" onClick={() => setEditing({ kind: "new" })}>
          <Plus size={22} aria-hidden="true" /> Добавить вопрос
        </button>
      )}
    </section>
  )
}

function QuestionCard({
  question,
  number,
  busy,
  onEdit,
  onDelete,
}: {
  question: TeacherQuestion
  number: number
  busy: boolean
  onEdit: () => void
  onDelete: () => void
}) {
  const [confirm, setConfirm] = useState(false)
  return (
    <article className="tq-question" aria-label={`Вопрос ${number}`}>
      <header>
        <span className="tq-num" aria-hidden="true">{number}</span>
        <h3>{question.prompt}</h3>
        <span className="tq-worth" title="Очков за верный ответ"><Lightbulb size={16} aria-hidden="true" /> +{question.points}</span>
      </header>
      <ul className="tq-answers">
        {question.options.map((option, i) => (
          <li key={option} data-correct={option === question.correct}>
            <span className="tq-letter" aria-hidden="true">{KNOWLEDGE_OPTION_LETTERS[i]}</span>
            {option}
            {option === question.correct && <span className="tq-sr"> (верный)</span>}
          </li>
        ))}
      </ul>
      {question.explanation && <p className="tq-explain">{question.explanation}</p>}
      <footer>
        <span className="tq-stat">
          {question.answered > 0 ? `Ответили ${question.answered}, верно ${question.answeredRight}` : "Ещё никто не отвечал"}
        </span>
        <span className="tq-row-actions">
          {confirm ? (
            <>
              <button type="button" className="tq-btn tq-btn-danger" disabled={busy} onClick={onDelete}>Удалить</button>
              <button type="button" className="tq-btn" onClick={() => setConfirm(false)}>Отмена</button>
            </>
          ) : (
            <>
              <button type="button" className="tq-icon-btn" aria-label={`Изменить вопрос ${number}`} title="Изменить" onClick={onEdit}>
                <Pencil size={18} aria-hidden="true" />
              </button>
              <button type="button" className="tq-icon-btn" aria-label={`Удалить вопрос ${number}`} title="Удалить" onClick={() => setConfirm(true)}>
                <Trash2 size={18} aria-hidden="true" />
              </button>
            </>
          )}
        </span>
      </footer>
    </article>
  )
}

/** Подсказка учителю: какие темы давать квизам каждого ранга. */
function RankTopics() {
  return (
    <details className="tq-topics">
      <summary><Award size={18} aria-hidden="true" /> Темы по рангам</summary>
      <ol>
        {QUIZ_RANK_TOPICS.map((topic, rank) => (
          <li key={rankNames[rank]}><strong>{rankNames[rank]}:</strong> {topic}</li>
        ))}
      </ol>
    </details>
  )
}

/**
 * Для какого ранга квиз: восемь значков в один ряд. Квиз получат ученики этого ранга и выше, вперемешку
 * с вопросами прошлых рангов, так они повторяют старое. Цифра у значка: сколько у преподавателя квизов на ранг.
 */
export function RankLadder({ minRank, quizzes, busy, onPick }: { minRank: number; quizzes: TeacherQuiz[]; busy: boolean; onPick: (rank: number) => void }) {
  const coverage = quizRankCoverage(quizzes)
  return (
    <section className="tq-ladder" aria-label="Для какого ранга">
      <p className="tq-ladder-title">Для какого ранга</p>
      <div className="tq-ladder-row" role="group" aria-label="Ранг квиза">
        {rankNames.map((name, rank) => (
          <button
            key={name}
            type="button"
            className="tq-rk"
            aria-pressed={rank === minRank}
            data-below={rank < minRank}
            disabled={busy}
            title={coverage[rank] > 0 ? `${name}: квизов ${coverage[rank]}` : name}
            onClick={() => onPick(rank)}
          >
            <RankIcon index={rank} size={30} />
            <b>{name}</b>
            {coverage[rank] > 0 && <span className="tq-rk-n">{coverage[rank]}</span>}
          </button>
        ))}
      </div>
      <p className="tq-ladder-who">
        {minRank === 0 ? "Получат ученики всех рангов" : `Получат ученики от ранга ${rankNames[minRank]} и выше, вперемешку с вопросами прошлых рангов`}
      </p>
    </section>
  )
}

/** Темы ранга крупно и идеи вопросов: нажал на идею, и она подставляется в новый вопрос. */
export function QuizHint({ rank, onPickIdea }: { rank: number; onPickIdea: (prompt: string) => void }) {
  return (
    <aside className="tq-hint" aria-label={`Темы ранга ${rankNames[rank]}`} style={{ "--tq-rank": `var(--rank-${rank})` } as React.CSSProperties}>
      <div className="tq-topic">
        <span className="tq-topic-icon" aria-hidden="true"><RankIcon index={rank} size={34} /></span>
        <span>
          <small>Темы ранга {rankNames[rank]}</small>
          <strong>{QUIZ_RANK_TOPICS[rank] ?? ""}</strong>
        </span>
      </div>
      <p className="tq-hint-sub">Идеи вопросов</p>
      <ul className="tq-ideas">
        {quizRankIdeas(rank).map((idea) => (
          <li key={idea}>
            <button type="button" className="tq-idea" onClick={() => onPickIdea(idea)}>
              <Plus size={16} aria-hidden="true" /> {idea}
            </button>
          </li>
        ))}
      </ul>
    </aside>
  )
}
