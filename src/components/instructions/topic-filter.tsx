"use client"

import { useEffect, useRef, useState, type CSSProperties } from "react"
import Link from "next/link"
import { SlidersHorizontal } from "lucide-react"
import { topicHue } from "@/lib/instructions/topic-edit"

/** Кнопка «Фильтр»: список тем-тегов во всплывающем окне. Тема выбирается ссылкой, страница каталога перезагружается с ней. */
export function TopicFilter({ topics, active, resetHref }: { topics: { name: string; href: string }[]; active: string; resetHref: string }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => setOpen(false), [active])
  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent) { if (e.key === "Escape") setOpen(false) }
      else if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("pointerdown", close)
    document.addEventListener("keydown", close)
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close) }
  }, [open])

  return (
    <div className="instruction-filter" ref={ref}>
      <button type="button" className="instruction-chip" aria-haspopup="true" aria-expanded={open} aria-current={active ? "page" : undefined} onClick={() => setOpen((v) => !v)}>
        <SlidersHorizontal size={16} aria-hidden="true" />
        {active ? <span className="instruction-topic-name" style={{ "--h": topicHue(active) } as CSSProperties}>#{active}</span> : "Фильтр"}
      </button>
      {open && (
        <div className="instruction-filter-pop" role="group" aria-label="Темы">
          {active && <Link href={resetHref} className="instruction-chip">Сбросить</Link>}
          {topics.length === 0 && <p>Тем пока нет.</p>}
          {topics.map(({ name, href }) => (
            <Link key={name} href={href} className="instruction-chip instruction-topic-chip" style={{ "--h": topicHue(name) } as CSSProperties} aria-current={active === name ? "page" : undefined}><i>#</i>{name}</Link>
          ))}
        </div>
      )}
    </div>
  )
}
