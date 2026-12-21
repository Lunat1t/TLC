"use client"

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"
import { ChevronDown, ChevronUp } from "lucide-react"
import { KITS, kitInfo, type KitId } from "@/lib/kits"
import { KitScene } from "./kit-scenes"
import { saveKit, useKit } from "./use-kit"
import "./kit-selector.css"

/** Анимации выключаются при «меньше движения» и в лёгком режиме (`data-lite`). */
function useStill(): boolean {
  const [still, setStill] = useState(false)
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)")
    const update = () => setStill(false && (media.matches || document.documentElement.hasAttribute("data-lite")))
    update()
    media.addEventListener("change", update)
    return () => media.removeEventListener("change", update)
  }, [])
  return still
}

/**
 * Центр главного экрана: толстая белая рамка, внутри — страница выбранного набора с живой мини-сценой.
 * Справа стрелки листают наборы; ещё можно свайпом по рамке и стрелками клавиатуры. Фон страницы в цвет набора.
 */
export function KitSelector() {
  const kit = useKit()
  const info = kitInfo(kit)
  const index = Math.max(0, KITS.findIndex((item) => item.id === kit))
  const still = useStill()
  const swipe = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const root = document.documentElement
    root.dataset.kit = kit
    // Плавная смена фона включается после первой отрисовки, чтобы при открытии не мигал фон по умолчанию.
    const frame = requestAnimationFrame(() => { root.dataset.kitReady = "" })
    return () => { cancelAnimationFrame(frame); delete root.dataset.kit; delete root.dataset.kitReady }
  }, [kit])

  function step(delta: number) {
    saveKit(KITS[(index + delta + KITS.length) % KITS.length].id as KitId)
  }

  function onKey(event: KeyboardEvent<HTMLElement>) {
    const delta = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key]
    if (!delta) return
    event.preventDefault()
    step(delta)
  }

  function onPointerUp(event: PointerEvent<HTMLElement>) {
    const start = swipe.current
    swipe.current = null
    if (!start) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    const along = Math.abs(dx) > Math.abs(dy) ? dx : dy
    if (Math.abs(along) > 40) step(along < 0 ? 1 : -1)
  }

  return (
    <div className="kit-home">
      <section
        className="kit-frame"
        aria-label="Конструктор"
        aria-roledescription="карусель"
        tabIndex={0}
        onKeyDown={onKey}
        onPointerDown={(event) => { swipe.current = { x: event.clientX, y: event.clientY } }}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { swipe.current = null }}
      >
        <div key={kit} className="kit-page" aria-live="polite">
          <KitScene kit={kit} still={still} />
          <div className="kit-title">
            <h1>{info.label}</h1>
            <span>{info.maker}</span>
            {!info.ready && <em className="kit-soon">скоро</em>}
          </div>
        </div>

        <div className="kit-arrows">
          <button type="button" className="kit-arrow" aria-label="Предыдущий набор" onClick={() => step(-1)}>
            <ChevronUp aria-hidden="true" />
          </button>
          <button type="button" className="kit-arrow" aria-label="Следующий набор" onClick={() => step(1)}>
            <ChevronDown aria-hidden="true" />
          </button>
        </div>

        <ol className="kit-dots" aria-hidden="true">
          {KITS.map((item) => <li key={item.id} data-on={item.id === kit ? "" : undefined} />)}
        </ol>
      </section>
    </div>
  )
}
