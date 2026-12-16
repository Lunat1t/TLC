"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useAccess } from "@/components/auth/access-provider"
import { SubscriptionGate } from "@/components/billing/subscription-gate"
import { useVerticalRoad } from "@/components/ui/use-vertical-road"
import { RankIcon } from "@/components/roadmap/rank-icon"
import { isMissingRoadmapMigrationError } from "@/lib/roadmap"
import { parseRoadmapStatePayload, type RoadmapStatePayload } from "@/lib/roadmap-client"
import { RANK_RIBBON_END, RANK_THRESHOLDS, computeRibbon, type RibbonState } from "@/lib/rank-scale"
import { rankNames } from "@/lib/student-level"
import { loadKnowledgePoints } from "@/lib/knowledge-client"
import { createClient } from "@/utils/supabase/client"
import "./rank-ribbon.css"

const CONFETTI = ["#f5a524", "#0ea5e9", "#2fbf71", "#e0405a", "#8f5cf0"]

/** Доля пути внутри участка ранга: участок идёт от порога ранга до порога следующего. */
function segmentFill(rank: number, points: number): number {
  const start = RANK_THRESHOLDS[rank]
  const end = rank < RANK_THRESHOLDS.length - 1 ? RANK_THRESHOLDS[rank + 1] : RANK_RIBBON_END
  return Math.min(1, Math.max(0, (points - start) / (end - start)))
}

function segmentOf(points: number): number {
  let rank = 0
  RANK_THRESHOLDS.forEach((threshold, index) => {
    if (points >= threshold) rank = index
  })
  return rank
}

export function RankRibbon() {
  const { userId, role, canAccessLearning, ready, error: accessError, refreshProfile, profile } = useAccess()
  const [payload, setPayload] = useState<RoadmapStatePayload | null>(null)
  const [knowledge, setKnowledge] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [subscriptionRequired, setSubscriptionRequired] = useState(false)
  const load = useCallback(async () => {
    if (!userId) return
    if (!canAccessLearning) {
      setSubscriptionRequired(true)
      setLoading(false)
      return
    }
    setLoading(true)
    setLoadError("")
    try {
      const { data, error } = await createClient().rpc("tlc_roadmap_state")
      if (error) {
        if (String(error.message || "").toLowerCase().includes("subscription_required")) {
          setSubscriptionRequired(true)
          return
        }
        if (isMissingRoadmapMigrationError(error)) {
          setPayload(parseRoadmapStatePayload({}))
          return
        }
        throw error
      }
      setPayload(parseRoadmapStatePayload(data))
      setKnowledge(await loadKnowledgePoints())
    } catch {
      setLoadError("Не удалось загрузить ленту рангов. Попробуйте обновить страницу.")
    } finally {
      setLoading(false)
    }
  }, [canAccessLearning, userId])

  useEffect(() => {
    if (ready && userId) void load()
  }, [ready, userId, load])

  const ribbon = useMemo(
    () => (payload ? computeRibbon(payload.cards, payload.progress, knowledge) : null),
    [payload, knowledge]
  )

  if (!ready || (userId && loading && !payload)) {
    return <main className="rr-page"><div className="rr-empty" role="status">Загружаем ленту рангов…</div></main>
  }
  if (!userId) {
    return (
      <main className="rr-page">
        <div className="rr-empty">
          <p>Войдите в Brick Studio, чтобы увидеть ленту рангов.</p>
          <Link href="/login?next=/ranks" className="rr-btn">Войти</Link>
        </div>
      </main>
    )
  }
  if (accessError) {
    return (
      <main className="rr-page">
        <div className="rr-empty" role="alert">
          <p>Не удалось проверить аккаунт.</p>
          <button type="button" className="rr-btn" onClick={() => void refreshProfile()}>Повторить</button>
        </div>
      </main>
    )
  }
  if (subscriptionRequired || !canAccessLearning) {
    return <main className="rr-page"><SubscriptionGate userId={userId} nextPath="/ranks" canJoinSchool={role !== "parent"} /></main>
  }
  if (loadError || !ribbon) {
    return (
      <main className="rr-page">
        <div className="rr-empty" role="alert">
          <p>{loadError || "Нет данных."}</p>
          <button type="button" className="rr-btn" onClick={() => void load()}>Повторить</button>
        </div>
      </main>
    )
  }

  return <RankRibbonView ribbon={ribbon} nickname={profile?.nickname || "Я"} storageKey={`tlc:ribbon-rank:${userId}`} />
}

/** Сама лента: показывает уже посчитанный путь ученика. */
export function RankRibbonView({ ribbon, nickname, storageKey }: { ribbon: RibbonState; nickname: string; storageKey: string | null }) {
  const [active, setActive] = useState(0)
  const [popRank, setPopRank] = useState<number | null>(null)
  const [banner, setBanner] = useState<number | null>(null)
  const ribRef = useRef<HTMLDivElement>(null)
  const navRef = useRef<HTMLElement>(null)
  const segRefs = useRef<(HTMLDivElement | null)[]>([])
  // На телефоне лента идёт сверху вниз (rank-ribbon.css), поэтому листается по вертикали.
  const vertical = useVerticalRoad()

  const goTo = useCallback((index: number, instant = false) => {
    const rib = ribRef.current
    const seg = segRefs.current[index]
    if (!rib || !seg) return
    const behavior = instant ? "auto" : "smooth"
    if (vertical) rib.scrollTo({ top: Math.max(0, seg.offsetTop - (index === 0 ? 0 : 40)), behavior })
    else rib.scrollTo({ left: Math.max(0, seg.offsetLeft - (index === 0 ? 0 : 70)), behavior })
  }, [vertical])

  // Лента открывается на ранге ученика, а при повороте телефона снова встаёт на него.
  useEffect(() => {
    goTo(ribbon.rank, true)
    setActive(ribbon.rank)
  }, [ribbon.rank, goTo])

  // На телефоне полоска мини-значков листается вбок: выбранный ранг держим на виду.
  useEffect(() => {
    const nav = navRef.current
    const button = nav?.children[active] as HTMLElement | undefined
    if (!vertical || !nav || !button) return
    nav.scrollTo({ left: Math.max(0, button.offsetLeft - (nav.clientWidth - button.offsetWidth) / 2), behavior: "smooth" })
  }, [active, vertical])

  // Если ранг вырос с прошлого визита, показываем награду.
  useEffect(() => {
    const key = storageKey
    let seen: number | null = null
    try {
      const saved = (key ? localStorage.getItem(key) : null)
      seen = saved === null ? null : Number(saved)
      if (key) localStorage.setItem(key, String(ribbon.rank))
    } catch { /* память браузера необязательна */ }
    if (seen !== null && Number.isFinite(seen) && ribbon.rank > seen) {
      setPopRank(ribbon.rank)
      setBanner(ribbon.rank)
      const t1 = window.setTimeout(() => setBanner(null), 2700)
      const t2 = window.setTimeout(() => setPopRank(null), 1200)
      return () => {
        window.clearTimeout(t1)
        window.clearTimeout(t2)
      }
    }
  }, [ribbon.rank, storageKey])

  function onScroll() {
    const rib = ribRef.current
    if (!rib) return
    const middle = vertical ? rib.scrollTop + rib.clientHeight / 3 : rib.scrollLeft + rib.clientWidth / 2
    let current = 0
    let best = Infinity
    segRefs.current.forEach((seg, index) => {
      if (!seg) return
      const distance = Math.abs((vertical ? seg.offsetTop : seg.offsetLeft) - middle)
      if (distance < best) {
        best = distance
        current = index
      }
    })
    setActive(current)
  }

  // Колесо мыши листает ленту вбок, стрелки клавиатуры тоже. Вертикальная лента листается сама.
  useEffect(() => {
    const rib = ribRef.current
    if (!rib || vertical) return
    function onWheel(event: WheelEvent) {
      if (!rib || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
      event.preventDefault()
      rib.scrollLeft += event.deltaY
    }
    rib.addEventListener("wheel", onWheel, { passive: false })
    return () => rib.removeEventListener("wheel", onWheel)
  }, [vertical])

  function onKeyDown(event: React.KeyboardEvent) {
    if (vertical) return
    if (event.key === "ArrowRight") ribRef.current?.scrollBy({ left: 240, behavior: "smooth" })
    if (event.key === "ArrowLeft") ribRef.current?.scrollBy({ left: -240, behavior: "smooth" })
  }

  const meSegment = segmentOf(ribbon.markerPoints)
  return (
    <main className="rr-page">
      <h1 className="rr-sr">Лента рангов</h1>
      <div className="rr-screen">
        {banner !== null && (
          <div className="rr-banner" role="status">
            <RankIcon index={banner} size={40} />
            <div>Новый ранг<small>{rankNames[banner]}</small></div>
          </div>
        )}
        <div className="rr-rib" ref={ribRef} onScroll={onScroll} onKeyDown={onKeyDown} tabIndex={0} role="region" aria-label={vertical ? "Лента рангов, листается вниз" : "Лента рангов, листается вбок"}>
          <div className="rr-track">
            {rankNames.map((name, index) => {
              const last = index === rankNames.length - 1
              const fill = segmentFill(index, ribbon.markerPoints)
              const reached = ribbon.markerPoints >= RANK_THRESHOLDS[index]
              const here = ribbon.builds.filter((b) => segmentOf(b.at) === index)
              return (
                <div
                  key={name}
                  ref={(el) => { segRefs.current[index] = el }}
                  className={`rr-seg${last ? " rr-last" : ""}${index === 0 ? " rr-first" : ""}`}
                >
                  <div className="rr-line" />
                  <div className={`rr-fill${fill < 1 ? " rr-partial" : ""}`} style={{ "--rr-at": fill } as React.CSSProperties} />
                  <button
                    type="button"
                    className={`rr-stn${reached ? "" : " rr-lock"}${popRank === index ? " rr-pop" : ""}`}
                    aria-label={`${name}, от ${RANK_THRESHOLDS[index]} очков`}
                    onClick={() => goTo(index)}
                  >
                    <span className="rr-ic">
                      <RankIcon index={index} size={60} />
                      {popRank === index && CONFETTI.concat(CONFETTI, CONFETTI).slice(0, 14).map((color, i) => {
                        const angle = (i / 14) * Math.PI * 2
                        const dist = 60 + ((i * 37) % 50)
                        return (
                          <i
                            key={i}
                            className="rr-cf"
                            style={{ "--dx": `${Math.cos(angle) * dist}px`, "--dy": `${Math.sin(angle) * dist}px`, "--r": `${(i * 53) % 360}deg`, background: color } as React.CSSProperties}
                          />
                        )
                      })}
                    </span>
                    <b>{name}</b>
                  </button>
                  <span className="rr-th" aria-hidden="true">{RANK_THRESHOLDS[index]}</span>
                  {here.map((build, i) => {
                    const start = RANK_THRESHOLDS[index]
                    const end = last ? RANK_RIBBON_END : RANK_THRESHOLDS[index + 1]
                    const at = Math.min(1, (build.at - start) / (end - start))
                    const low = (ribbon.builds.indexOf(build)) % 2 === 1
                    return (
                      <div
                        key={build.cardId}
                        className={`rr-bot rr-${build.kit}${low ? " rr-low" : ""}`}
                        style={{ "--rr-at": at, "--rot": `${i % 2 ? 4 : -4}deg` } as React.CSSProperties}
                        title={`${build.title} · +${build.points} оч.`}
                      >
                        {build.coverUrl ? <img src={build.coverUrl} alt="" loading="lazy" /> : <span aria-hidden="true">🤖</span>}
                        <span className="rr-sr">{build.title}, {build.points} очков</span>
                      </div>
                    )
                  })}
                  {meSegment === index && (
                    <div className="rr-me" style={{ "--rr-at": segmentFill(index, ribbon.markerPoints) } as React.CSSProperties}>
                      <div className="rr-av" aria-hidden="true">{nickname.trim().slice(0, 1).toUpperCase() || "Я"}</div>
                      <div className="rr-pt">{ribbon.totalPoints}</div>
                      <span className="rr-sr">Вы здесь: {ribbon.totalPoints} очков, ранг {rankNames[ribbon.rank]}</span>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
        <nav className="rr-nav" aria-label="Ранги" ref={navRef}>
          {rankNames.map((name, index) => (
            <button
              key={name}
              type="button"
              className={`${active === index ? "rr-act" : ""}${ribbon.markerPoints < RANK_THRESHOLDS[index] ? " rr-lock" : ""}`}
              aria-label={name}
              onClick={() => goTo(index)}
            >
              <RankIcon index={index} size={34} />
              <span>{name}</span>
            </button>
          ))}
        </nav>
      </div>
    </main>
  )
}
