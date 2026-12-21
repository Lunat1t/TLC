"use client"

import { useEffect, useRef, type CSSProperties, type KeyboardEvent } from "react"
import { KITS, kitInfo, type KitId, type KitStyle } from "@/lib/kits"
import { KitArt } from "./kit-art"
import { saveKit, useKit } from "./use-kit"
import "./kit-selector.css"

/** Центр главного экрана: ряд наборов, как игры на консоли. Выбранный подсвечен, фон страницы берёт его цвет. */
export function KitSelector({ variant = "cards" }: { variant?: KitStyle }) {
  const kit = useKit()
  const refs = useRef<Record<string, HTMLButtonElement | null>>({})

  useEffect(() => {
    const root = document.documentElement
    root.dataset.kit = kit
    // Плавная смена фона включается после первой отрисовки, чтобы при открытии не мигал фон по умолчанию.
    const frame = requestAnimationFrame(() => { root.dataset.kitReady = "" })
    return () => { cancelAnimationFrame(frame); delete root.dataset.kit; delete root.dataset.kitReady }
  }, [kit])

  // Выбранный набор всегда виден в ряду, даже после перезагрузки.
  useEffect(() => {
    refs.current[kit]?.scrollIntoView({ inline: "center", block: "nearest" })
  }, [kit])

  function pick(id: KitId, focus = false) {
    saveKit(id)
    if (focus) refs.current[id]?.focus()
  }

  function onKeyDown(event: KeyboardEvent, index: number) {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0
    if (!step) return
    event.preventDefault()
    pick(KITS[(index + step + KITS.length) % KITS.length].id, true)
  }

  return (
    <>
    <div className="kit-row" data-variant={variant} role="radiogroup" aria-label="Конструктор">
      {KITS.map((item, index) => {
        const selected = item.id === kit
        return (
          <button
            key={item.id}
            ref={(node) => { refs.current[item.id] = node }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            className="kit-card"
            data-kit={item.id}
            onClick={() => pick(item.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
            style={{ "--kit-accent": `var(--bs-kit-${item.id})` } as CSSProperties}
          >
            <span className="kit-card-art" data-initial={item.label.slice(0, 1)} aria-hidden="true"><KitArt kit={item.id} /></span>
            <span className="kit-card-name">{item.label}</span>
            <span className="kit-card-maker">{item.maker}</span>
            <span className="kit-card-tags">{item.tags.map((tag) => <span key={tag}>{tag}</span>)}</span>
          </button>
        )
      })}
    </div>
    <div className="kit-preview" data-variant={variant} aria-hidden="true">
      <KitArt kit={kit} />
      <span className="kit-preview-name">{kitInfo(kit).label}</span>
    </div>
    </>
  )
}
