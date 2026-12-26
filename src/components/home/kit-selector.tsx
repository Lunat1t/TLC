"use client"

import { useEffect, useRef, type CSSProperties, type KeyboardEvent } from "react"
import { KITS, type KitId } from "@/lib/kits"
import { KitPoster, kitPosterPhoto } from "./kit-poster"
import { saveKit, useKit } from "./use-kit"
import "./kit-selector.css"

const PRIMARY_KITS = KITS.filter((item) => item.ready)
const SECONDARY_KITS = KITS.filter((item) => !item.ready)
const ORDERED_KITS = [...PRIMARY_KITS, ...SECONDARY_KITS]

/**
 * Центр главного экрана: двухуровневая статичная сетка без слайдера.
 * Сверху два крупных постера готовых наборов (SPIKE Prime, EV3), снизу три компактные плитки «Скоро».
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
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % ORDERED_KITS.length
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + ORDERED_KITS.length) % ORDERED_KITS.length
    if (next < 0) return
    event.preventDefault()
    saveKit(ORDERED_KITS[next].id as KitId)
    btnRefs.current[next]?.focus()
  }

  return (
    <div className="kit-row" role="radiogroup" aria-label="Конструктор">
      <div className="kit-primary">
        {PRIMARY_KITS.map((item, index) => {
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

      <div className="kit-secondary">
        {SECONDARY_KITS.map((item, offset) => {
          const index = PRIMARY_KITS.length + offset
          const selected = item.id === kit
          return (
            <button
              key={item.id}
              ref={(el) => { btnRefs.current[index] = el }}
              type="button"
              role="radio"
              aria-checked={selected}
              className="kit-card kit-tile"
              style={{ "--kit-tint": `var(--bs-kit-${item.id})` } as CSSProperties}
              onClick={() => saveKit(item.id as KitId)}
              onKeyDown={(event) => handleKeyDown(event, index)}
            >
              <img className="kit-thumb" src={kitPosterPhoto(item.id)} alt="" aria-hidden="true" />
              <span className="kit-tile-meta">
                <strong className="kit-tile-title">{item.label}</strong>
                <span className="kit-soon-badge">Скоро</span>
              </span>
              <span className="sr-only">{item.label}, {item.maker}, скоро</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
