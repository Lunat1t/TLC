"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Check, Route, Wrench } from "lucide-react"
import { useAccess } from "@/components/auth/access-provider"
import { buildDeck } from "@/lib/deck"
import { mapKits } from "@/lib/map-kits"
import { DEFAULT_PLAY_MODE, PLAY_MODE_EVENT, playModeTitle, readPlayMode, type PlayModeId } from "@/lib/play-mode"
import { getRoadmapCardCoverUrl, isRoadmapKit, type RoadmapKitId } from "@/lib/roadmap"
import { parseRoadmapStatePayload, type RoadmapStatePayload } from "@/lib/roadmap-client"
import { createClient } from "@/utils/supabase/client"
import "./play.css"

type DeckError = "subscription" | "denied" | "failed"

const DECK_ERROR_TEXT: Record<DeckError, string> = {
  subscription: "Колода открывается по подписке школы или тарифу.",
  denied: "Колода открывается ученикам, которые прошли знакомство. Учитель смотрит учеников на странице «Ученики».",
  failed: "Не удалось загрузить колоду.",
}

/** База отказывает по двум причинам (нет подписки, нет доступа к роадмапу); всё остальное считаем сбоем и даём повторить. */
function deckError(cause: unknown): DeckError {
  const message = String((cause as { message?: unknown })?.message ?? "").toLowerCase()
  if (message.includes("subscription_required")) return "subscription"
  if (message.includes("roadmap access denied")) return "denied"
  console.error("Колода не загрузилась", cause)
  return "failed"
}

/** «Начать урок» ученика: колода роботов, открытых его рангом. Выбери карту и собирай по инструкции, учитель увидит ход сборки. */
export function DeckView() {
  const router = useRouter()
  const [mode, setMode] = useState<PlayModeId>(DEFAULT_PLAY_MODE)

  useEffect(() => {
    const sync = () => setMode(readPlayMode(window.localStorage))
    sync()
    window.addEventListener(PLAY_MODE_EVENT, sync)
    return () => window.removeEventListener(PLAY_MODE_EVENT, sync)
  }, [])

  // «Песочница» — это обычный каталог инструкций: он готовится на сервере и открывается сразу.
  useEffect(() => {
    if (mode === "free-instructions") router.replace("/instructions")
  }, [mode, router])

  return mode === "free-instructions" ? null : <GloryRoad title={playModeTitle(mode)} />
}

function GloryRoad({ title }: { title: string }) {
  const { userId, ready, canAccessLearning } = useAccess()
  const [kit, setKit] = useState<RoadmapKitId>("spike")
  const [payload, setPayload] = useState<RoadmapStatePayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState<DeckError | null>(null)

  useEffect(() => {
    if (!userId) return
    try {
      const saved = window.localStorage.getItem(`tlc:points-kit:${userId}`)
      if (isRoadmapKit(saved)) setKit(saved)
    } catch {
      // Набор по умолчанию.
    }
  }, [userId])

  const load = useCallback(async () => {
    setLoading(true)
    setFailed(null)
    try {
      const { data, error } = await createClient().rpc("tlc_roadmap_state")
      if (error) throw error
      setPayload(parseRoadmapStatePayload(data))
    } catch (cause) {
      setFailed(deckError(cause))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (ready && userId && canAccessLearning) void load()
    else if (ready) setLoading(false)
  }, [ready, userId, canAccessLearning, load])

  const deck = useMemo(
    () => (payload ? buildDeck(kit, payload.cards, payload.progress, payload.savedRanks[kit] ?? 0) : null),
    [kit, payload]
  )

  return (
    <main className="deck-page">
      <header className="deck-head">
        <h1>{title}</h1>
        <nav className="deck-kits" aria-label="Набор">
          {mapKits.map((item) => (
            <button key={item.id} type="button" className="deck-kit" aria-pressed={kit === item.id} onClick={() => setKit(item.id)}>
              {item.label}
            </button>
          ))}
        </nav>
        <Link href="/season" className="deck-kit deck-season">
          <Route size={18} aria-hidden="true" /> Дорога сезона
        </Link>
      </header>

      {loading ? (
        <p className="deck-note" role="status">Тасуем колоду…</p>
      ) : failed ? (
        <div className="deck-note" role="alert">
          <p>{DECK_ERROR_TEXT[failed]}</p>
          {failed === "failed" && <button type="button" className="deck-kit" onClick={() => void load()}>Повторить</button>}
        </div>
      ) : !canAccessLearning ? (
        <p className="deck-note">Колода открывается по подписке школы или тарифу.</p>
      ) : deck && deck.cards.length === 0 ? (
        <p className="deck-note">В этом наборе пока нет роботов для твоего ранга.</p>
      ) : (
        <>
          <ul className="deck-hand">
            {deck?.cards.map(({ card, tier, completed }) => {
              const cover = getRoadmapCardCoverUrl(card)
              return (
                <li key={card.id}>
                  <Link href={`/instructions/${encodeURIComponent(card.instructionSlug ?? "")}`} className={`deck-card${completed ? " is-done" : ""}`}>
                    <span className="deck-cover">
                      {cover ? <img src={cover} alt="" loading="lazy" /> : <Wrench size={32} aria-hidden="true" />}
                      {completed && <Check className="deck-check" size={22} aria-label="Зачтено" />}
                    </span>
                    <strong>{card.title}</strong>
                    <small>{tier}</small>
                  </Link>
                </li>
              )
            })}
          </ul>
          {deck && deck.locked > 0 && <p className="deck-note">Ещё {deck.locked} откроются на следующих рангах.</p>}
        </>
      )}
    </main>
  )
}
