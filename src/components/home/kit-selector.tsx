"use client"

import { useEffect, useRef, type KeyboardEvent } from "react"
import { KITS, type KitId } from "@/lib/kits"
import { KitPoster } from "./kit-poster"
import { saveKit, useKit } from "./use-kit"
import "./kit-selector.css"

/**
 * Центр главного экрана: статичная сетка из 4 постеров наборов без слайдера.
 * Выбранный набор подсвечен, фон страницы берёт его оттенок.
 */
export function KitSelector() {
  const kit = useKit()
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([])

  useEffect(() => {
    const root = document.documentElement
    root.dataset.kit = kit
    // Плавная смена фона включается после первой отрисовки, чтобы при открытии не мигал фон по умолчанию.
    const frame = requestAnimationFrame(() => { root.dataset.kitReady = "" })
    return () => { cancelAnimationFrame(frame); delete root.dataset.kit; delete root.dataset.kitReady }
  }, [kit])

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next = -1
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % KITS.length
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + KITS.length) % KITS.length
    if (next < 0) return
    event.preventDefault()
    saveKit(KITS[next].id as KitId)
    btnRefs.current[next]?.focus()
  }

  return (
    <div className="kit-row" role="radiogroup" aria-label="Конструктор">
      <div className="kit-grid">
        {KITS.map((item, index) => {
          const selected = item.id === kit
          return (
            <button
              key={item.id}
              ref={(el) => { btnRefs.current[index] = el }}
              type="button"
              role="radio"
              aria-checked={selected}
              className="kit-card"
              onClick={() => saveKit(item.id as KitId)}
              onKeyDown={(event) => handleKeyDown(event, index)}
            >
              <KitPoster kit={item.id} />
              <span className="sr-only">{item.label}, {item.maker}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
