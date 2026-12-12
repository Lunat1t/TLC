"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Check, Lightbulb, QrCode, Wrench } from "lucide-react"
import { useAccess } from "@/components/auth/access-provider"
import { SubscriptionGate } from "@/components/billing/subscription-gate"
import { rankNames } from "@/lib/student-level"
import { RankIcon } from "@/components/roadmap/rank-icon"
import { StudentQrDialog, type QrStudent } from "./student-qr-dialog"
import { ClassRibbon } from "./class-ribbon"
import { computeRibbon } from "@/lib/rank-scale"
import { SkillMark } from "@/components/roadmap/skill-mark"
import { isStudentOffline, loadOnlineStudents, minutesOnStep, PRESENCE_POLL_MS, pageProgress, setSkill, SLOW_STEP_MINUTES, studentStatus, trackStepSince, type ClassRpcClient, type ClassSkill, type OnlineStudent } from "@/lib/presence"
import { mapKits, tokenSkills } from "@/lib/map-kits"
import { computeKitRoadmapState, getRoadmapCardCoverUrl, type RoadmapCard, type RoadmapKitId } from "@/lib/roadmap"
import { mapRpcCard } from "@/lib/roadmap-client"
import { loadClassKnowledge, loadStudentRecord, loadStudentRecords, type StudentRecord } from "@/lib/teacher-students"
import { createClient } from "@/utils/supabase/client"
import "@/components/roadmap/roadmap.css"
import "./students.css"

const LIVE_LABEL = { offline: "не в сети", idle: "в сети", building: "собирает", built: "собрал" } as const

/** Страница «Ученики»: ранги и навыки всех учеников преподавателя и зачёт за собранных роботов. */
export function TeacherStudents() {
  const router = useRouter()
  const { ready, userId, role, isAdmin, canManageSchool, error: accessError, refreshProfile } = useAccess()
  const allowed = Boolean(userId && (role === "teacher" || isAdmin))
  const client = useMemo(() => createClient() as unknown as ClassRpcClient, [])

  const [kit, setKit] = useState<RoadmapKitId>("spike")
  const [cards, setCards] = useState<RoadmapCard[]>([])
  const [students, setStudents] = useState<OnlineStudent[]>([])
  // Сколько ученик на одном шаге: считаем по тому, что видел учитель с открытой страницей.
  const stepSince = useRef(new Map<string, { key: string; since: number }>())
  const [now, setNow] = useState(() => Date.now())
  const applyStudents = useCallback((list: OnlineStudent[]) => {
    const time = Date.now()
    stepSince.current = trackStepSince(stepSince.current, list, time)
    setNow(time)
    setStudents(list)
  }, [])
  const [records, setRecords] = useState<Record<string, StudentRecord | null>>({})
  const [knowledge, setKnowledge] = useState<Record<string, number>>({})
  const [query, setQuery] = useState("")
  const [openId, setOpenId] = useState<string | null>(null)
  const [qrFor, setQrFor] = useState<QrStudent[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    if (!ready || allowed || accessError) return
    router.replace(userId ? "/dashboard" : "/login?next=/teacher/students")
  }, [accessError, allowed, ready, router, userId])

  const load = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const [catalog, list] = await Promise.all([client.rpc("tlc_roadmap_admin_catalog"), loadOnlineStudents(client)])
      if (catalog.error) throw catalog.error
      const raw = (catalog.data as { cards?: unknown } | null)?.cards
      setCards(Array.isArray(raw) ? raw.map(mapRpcCard).filter((c): c is RoadmapCard => c !== null) : [])
      applyStudents(list)
      setRecords(await loadStudentRecords(client, list.map((s) => s.studentId)))
      setKnowledge(await loadClassKnowledge(client))
    } catch (cause) {
      setError(
        (cause as { code?: string })?.code === "42501"
          ? "Список виден преподавателю школы с активной подпиской."
          : "Не удалось загрузить учеников."
      )
    } finally {
      setLoading(false)
    }
  }, [applyStudents, client])

  useEffect(() => {
    if (ready && allowed && (canManageSchool || isAdmin)) void load()
  }, [allowed, canManageSchool, isAdmin, load, ready])

  // Кто в сети и что собирает: список обновляется сам, пока вкладка открыта. Ошибка опроса оставляет прежние данные.
  const polling = ready && allowed && (canManageSchool || isAdmin) && !loading
  useEffect(() => {
    if (!polling) return
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return
      loadOnlineStudents(client).then(applyStudents, () => {})
    }, PRESENCE_POLL_MS)
    return () => window.clearInterval(timer)
  }, [applyStudents, client, polling])

  async function toggle(studentId: string, card: RoadmapCard, skill: ClassSkill, done: boolean) {
    // Полученный ранг база не понижает, поэтому об этом спрашиваем до зачёта, который его повышает.
    const record = records[studentId]
    if (!record) return
    if (done) {
      const before = computeKitRoadmapState(card.kit, cards, record.progress, record.savedRanks[card.kit])
      const key = `${skill}Done` as const
      const current = record.progress[card.id] ?? { mechanicsDone: false, logicDone: false, creativityDone: false }
      const after = computeKitRoadmapState(
        card.kit, cards, { ...record.progress, [card.id]: { ...current, [key]: true } }, record.savedRanks[card.kit]
      )
      if (after.unlockedRank > before.unlockedRank) {
        const name = after.tiers[after.unlockedRank].rankName
        if (!window.confirm(`Ранг повысится до «${name}». Понизить его потом нельзя. Поставить зачёт?`)) return
      }
    }
    setBusy(true)
    setError("")
    try {
      await setSkill(client, studentId, card.id, skill, done)
      const next = await loadStudentRecord(client, studentId)
      setRecords((prev) => ({ ...prev, [studentId]: next }))
    } catch (cause) {
      setError(
        isStudentOffline(cause)
          ? "Ученик не в сети. Зачёт ставится только онлайн-ученику."
          : "Не удалось сохранить зачёт. Обновите страницу и проверьте отметку."
      )
    } finally {
      setBusy(false)
    }
  }

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? students.filter((s) => s.nickname.toLowerCase().includes(q)) : students
  }, [query, students])
  const onlineCount = students.filter((s) => s.online).length
  // Для ленты класса и строк: ранг и очки по общей шкале, как у самого ученика.
  const ribbons = useMemo(() => {
    const result: Record<string, ReturnType<typeof computeRibbon>> = {}
    for (const student of students) {
      const record = records[student.studentId]
      if (record) result[student.studentId] = computeRibbon(cards, record.progress, record.savedRanks, knowledge[student.studentId] ?? 0)
    }
    return result
  }, [cards, knowledge, records, students])
  const classMarkers = useMemo(
    () => visible.flatMap((student) => {
      const ribbon = ribbons[student.studentId]
      return ribbon ? [{ id: student.studentId, name: student.nickname, points: ribbon.totalPoints, rank: ribbon.rank, online: student.online }] : []
    }),
    [ribbons, visible]
  )

  if (!ready || (!allowed && !accessError)) {
    return (
      <main className="rm-page">
        <div className="rm-shell st-shell"><div className="rm-empty" role="status">Проверяем доступ…</div></div>
      </main>
    )
  }

  if (accessError) {
    return (
      <main className="rm-page">
        <div className="rm-shell st-shell">
          <div className="rm-empty" role="alert">
            <p>Не удалось проверить доступ.</p>
            <button type="button" className="rm-btn-primary" onClick={() => void refreshProfile()}>Повторить</button>
          </div>
        </div>
      </main>
    )
  }

  if (!canManageSchool && !isAdmin) {
    return (
      <main className="rm-page">
        <SubscriptionGate
          title="Ученики и зачёты"
          description="Ранги, навыки и зачёты учеников доступны по подписке Plus или Pro."
          userId={userId}
          nextPath="/teacher/students"
        />
      </main>
    )
  }

  return (
    <main className="rm-page">
      <div className="rm-shell st-shell">
        <div className="st-head">
          <h1>Ученики{students.length > 0 ? ` · ${students.length}` : ""}{onlineCount > 0 ? ` · онлайн ${onlineCount}` : ""}</h1>
          <nav className="rm-kits" aria-label="Набор">
            {mapKits.map((item) => (
              <button key={item.id} type="button" className="rm-kit-btn" aria-pressed={kit === item.id} onClick={() => setKit(item.id)}>
                {item.label}
              </button>
            ))}
          </nav>
          <input
            type="search"
            className="rm-mini-input st-search"
            placeholder="Найти ученика"
            aria-label="Найти ученика"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {visible.length > 0 && (
            <button
              type="button"
              className="rm-btn-secondary"
              onClick={() => setQrFor(visible.map((student) => ({ studentId: student.studentId, nickname: student.nickname })))}
            >
              <QrCode size={16} aria-hidden="true" /> QR для всех ({visible.length})
            </button>
          )}
        </div>

        {error && <div className="rm-banner is-error" role="alert">{error}</div>}

        {!loading && classMarkers.length > 0 && <ClassRibbon students={classMarkers} />}

        {loading ? (
          <div className="rm-empty" role="status">Загружаем учеников…</div>
        ) : students.length === 0 ? (
          !error && <div className="rm-empty">В школе пока нет учеников. Добавьте их кодом школы.</div>
        ) : (
          visible.map((student) => {
            const record = records[student.studentId]
            const state = record ? computeKitRoadmapState(kit, cards, record.progress, record.savedRanks[kit]) : null
            const open = openId === student.studentId && state !== null
            return (
              <section key={student.studentId} className={`rm-admin-tier${student.online ? "" : " is-offline"}`} aria-label={student.nickname}>
                <div className="st-row">
                  <div className="st-name">
                    <strong>{student.nickname}</strong>
                    {student.groupName && <small>{student.groupName}</small>}
                  </div>
                  <div className="st-live" aria-live="polite">
                    <span className="st-live-status">{LIVE_LABEL[studentStatus(student)]}</span>
                    {student.online && student.title && (
                      <small>
                        {student.title}
                        {student.page && student.pages ? ` · шаг ${student.page} из ${student.pages}` : ""}
                      </small>
                    )}
                    {student.online && student.instructionId && !student.built && (() => {
                      const seen = stepSince.current.get(student.studentId)
                      const minutes = seen ? minutesOnStep(seen.since, now) : 0
                      return minutes >= 1 ? <small className={minutes >= SLOW_STEP_MINUTES ? "st-slow" : undefined}>{minutes} мин на этом шаге</small> : null
                    })()}
                    {student.online && student.instructionId && (
                      <span className="st-bar" aria-hidden="true"><span style={{ width: `${student.built ? 100 : pageProgress(student)}%` }} /></span>
                    )}
                  </div>
                  {state ? (
                    <>
                      <div className="st-rank">
                        <RankIcon index={ribbons[student.studentId]?.rank ?? state.unlockedRank} size={32} />
                        <span>
                          <strong>{rankNames[ribbons[student.studentId]?.rank ?? state.unlockedRank]}</strong>
                          <small>{ribbons[student.studentId]?.totalPoints ?? state.totalPoints} очк.</small>
                        </span>
                      </div>
                      <div className="st-skills">
                        <span title="Знание: очки за тесты в начале урока">
                          <Lightbulb size={16} aria-hidden="true" />
                          <span className="st-skill-name">Знание</span>
                          <strong>{knowledge[student.studentId] ?? 0}</strong>
                        </span>
                        {tokenSkills.map((skill) => (
                          <span key={skill.id} title={skill.label}>
                            <SkillMark id={skill.id} />
                            <span className="st-skill-name">{skill.label}</span>
                            <strong>{state.skillPoints[skill.id]}</strong>
                          </span>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="rm-btn-secondary"
                        aria-label={`QR-вход: ${student.nickname}`}
                        title="QR-вход"
                        onClick={() => setQrFor([{ studentId: student.studentId, nickname: student.nickname }])}
                      >
                        <QrCode size={16} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className={open ? "rm-btn-secondary" : "rm-btn-primary"}
                        aria-expanded={open}
                        onClick={() => setOpenId(open ? null : student.studentId)}
                      >
                        {open ? "Закрыть" : "Зачёт"}
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="st-failed">Не удалось загрузить прогресс.</span>
                      <button type="button" className="rm-btn-secondary" onClick={() => void load()}>Повторить</button>
                    </>
                  )}
                </div>

                {open && !student.online && <p className="st-failed">Ученик не в сети: зачёт ставится только онлайн.</p>}
                {open && state.tiers.every((tier) => tier.cards.length === 0) && (
                  <p className="st-failed">Для этого набора на карте пока нет роботов.</p>
                )}
                {open && state.tiers.map((tier) => {
                  if (tier.cards.length === 0) return null
                  return (
                    <div key={tier.rankIndex} style={{ display: "grid", gap: 8 }}>
                      <strong style={{ fontSize: 14 }}>{tier.numeral} · {tier.rankName}</strong>
                      {tier.cards.map((card) => {
                        const progress = record?.progress[card.id]
                        const cover = getRoadmapCardCoverUrl(card)
                        return (
                          <div key={card.id} className="rm-admin-card-row">
                            <div className="rm-admin-thumb">
                              {cover ? <img src={cover} alt="" /> : <Wrench size={16} aria-hidden="true" />}
                            </div>
                            <strong style={{ fontSize: 14 }}>{card.title}</strong>
                            <div className="rm-admin-controls">
                              {tokenSkills.map((skill) => {
                                const pts = card[`${skill.id}Points`]
                                if (pts <= 0) return null
                                const done = Boolean(progress?.[`${skill.id}Done`])
                                return (
                                  <button
                                    key={skill.id}
                                    type="button"
                                    className={done ? "rm-btn-primary" : "rm-btn-secondary"}
                                    aria-pressed={done}
                                    disabled={busy || !student.online}
                                    onClick={() => void toggle(student.studentId, card, skill.id, !done)}
                                  >
                                    {done && <Check size={14} aria-hidden="true" />}
                                    {skill.label} +{pts}
                                  </button>
                                )
                              })}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )
                })}
              </section>
            )
          })
        )}
      </div>
      {qrFor && <StudentQrDialog students={qrFor} onClose={() => setQrFor(null)} />}
    </main>
  )
}
