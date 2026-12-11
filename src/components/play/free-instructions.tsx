"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Wrench } from "lucide-react"
import { useAccess } from "@/components/auth/access-provider"
import { catalogCoverUrl } from "@/lib/instructions/card-cover"
import { mapKits } from "@/lib/map-kits"
import type { CatalogCard } from "@/lib/instructions/types"
import "./play.css"

const MAX_PAGES = 30

/** Весь каталог по страницам: темы для кнопок берутся из самих карточек. */
async function loadCatalog(kit: string): Promise<CatalogCard[]> {
  const items: CatalogCard[] = []
  let cursor: string | null = null
  for (let page = 0; page < MAX_PAGES; page++) {
    const params = new URLSearchParams({ kit })
    if (cursor) params.set("cursor", cursor)
    const response = await fetch(`/api/instructions?${params}`)
    if (!response.ok) throw new Error("catalog")
    const body = (await response.json()) as { items: CatalogCard[]; nextCursor: string | null }
    items.push(...body.items)
    cursor = body.nextCursor
    if (!cursor) break
  }
  return items
}

/** Режим «Свободные инструкции»: ученик сам выбирает, что собирать; сверху кнопки по темам (Машины, Роботы, Вентиляторы…). */
export function FreeInstructions({ title }: { title: string }) {
  const { ready, canAccessLearning } = useAccess()
  const [kit, setKit] = useState<string>("spike")
  const [topic, setTopic] = useState<string | null>(null)
  const [items, setItems] = useState<CatalogCard[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!ready || !canAccessLearning) return
    let live = true
    setItems(null)
    setFailed(false)
    setTopic(null)
    loadCatalog(kit).then(
      (list) => live && setItems(list),
      () => live && setFailed(true)
    )
    return () => { live = false }
  }, [ready, canAccessLearning, kit, attempt])

  const topics = useMemo(() => {
    const count = new Map<string, number>()
    for (const item of items ?? []) for (const name of new Set(item.topics)) count.set(name, (count.get(name) ?? 0) + 1)
    return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ru")).map(([name]) => name)
  }, [items])
  const shown = topic ? (items ?? []).filter((item) => item.topics.includes(topic)) : items ?? []

  return (
    <main className="deck-page">
      <header className="deck-head">
        <h1>{title}</h1>
        <nav className="deck-kits" aria-label="Набор">
          {mapKits.filter((item) => item.id === "spike" || item.id === "ev3").map((item) => (
            <button key={item.id} type="button" className="deck-kit" aria-pressed={kit === item.id} onClick={() => setKit(item.id)}>
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      {topics.length > 0 && (
        <nav className="deck-kits deck-topics" aria-label="Тема">
          <button type="button" className="deck-kit" aria-pressed={topic === null} onClick={() => setTopic(null)}>Все</button>
          {topics.map((name) => (
            <button key={name} type="button" className="deck-kit" aria-pressed={topic === name} onClick={() => setTopic(name)}>{name}</button>
          ))}
        </nav>
      )}

      {ready && !canAccessLearning ? (
        <p className="deck-note">Инструкции открываются по подписке школы или тарифу.</p>
      ) : failed ? (
        <div className="deck-note" role="alert">
          <p>Не удалось загрузить инструкции.</p>
          <button type="button" className="deck-kit" onClick={() => setAttempt((n) => n + 1)}>Повторить</button>
        </div>
      ) : !items ? (
        <p className="deck-note" role="status">Загружаем инструкции…</p>
      ) : shown.length === 0 ? (
        <p className="deck-note">В этой теме пока нет инструкций.</p>
      ) : (
        <ul className="deck-hand">
          {shown.map((item) => {
            const cover = catalogCoverUrl(item)
            return (
              <li key={item.id}>
                <Link href={`/instructions/${encodeURIComponent(item.slug)}`} className="deck-card">
                  <span className="deck-cover">
                    {cover ? <img src={cover} alt="" loading="lazy" /> : <Wrench size={32} aria-hidden="true" />}
                  </span>
                  <strong>{item.title}</strong>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </main>
  )
}
