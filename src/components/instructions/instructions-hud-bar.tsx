"use client"

import { useEffect, useState } from "react"
import { createPortal } from "react-dom"
import Link from "next/link"
import { Search } from "lucide-react"
import { TopicFilter } from "./topic-filter"

type Chip = { id: string; label: string; href: string }

/**
 * Панель каталога (набор, «Фильтр», поиск) живёт в HUD между «Назад» и «Домой»:
 * страница кладёт её в слот `#hud-slot` через портал, пока открыт каталог.
 */
export function InstructionsHudBar({ chips, kit, topics, topic, resetHref, q }: {
  chips: Chip[]
  kit: string
  topics: { name: string; href: string }[]
  topic: string
  resetHref: string
  q: string
}) {
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useEffect(() => setSlot(document.getElementById("hud-slot")), [])
  if (!slot) return null
  return createPortal(
    <div className="instruction-toolbar instruction-hud-bar">
      {chips.length > 0 && (
        <nav className="instruction-chips" aria-label="Набор">
          {chips.map((chip) => (
            <Link key={chip.id || "all"} href={chip.href} className="instruction-chip" aria-current={kit === chip.id ? "page" : undefined}>{chip.label}</Link>
          ))}
        </nav>
      )}
      <TopicFilter topics={topics} active={topic} resetHref={resetHref} />
      <form action="/instructions" className="instruction-search" role="search">
        {kit && <input type="hidden" name="kit" value={kit} />}
        {topic && <input type="hidden" name="topic" value={topic} />}
        <input name="q" type="search" defaultValue={q} placeholder="Найти сборку" aria-label="Найти сборку" />
        <button type="submit" aria-label="Найти"><Search size={18} aria-hidden="true" /></button>
      </form>
    </div>,
    slot
  )
}
