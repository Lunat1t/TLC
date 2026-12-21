"use client"

import { useEffect } from "react"
import { Carousel_001 } from "@/components/ui/skiper-ui/skiper47"
import { KITS, type KitId } from "@/lib/kits"
import { KitPoster } from "./kit-poster"
import { saveKit, useKit } from "./use-kit"
import "./kit-selector.css"

/**
 * Центр главного экрана: карусель постеров наборов (Skiper UI 47, coverflow). Выбранный набор стоит по центру
 * и подсвечен, фон страницы берёт его оттенок. Выбор: свайп, клик по соседнему постеру, стрелки.
 */
export function KitSelector() {
  const kit = useKit()
  const index = Math.max(0, KITS.findIndex((item) => item.id === kit))

  useEffect(() => {
    const root = document.documentElement
    root.dataset.kit = kit
    // Плавная смена фона включается после первой отрисовки, чтобы при открытии не мигал фон по умолчанию.
    const frame = requestAnimationFrame(() => { root.dataset.kitReady = "" })
    return () => { cancelAnimationFrame(frame); delete root.dataset.kit; delete root.dataset.kitReady }
  }, [kit])

  return (
    <div className="kit-row" role="radiogroup" aria-label="Конструктор">
      <Carousel_001
        className="kit-carousel"
        items={KITS.map((item) => {
          const selected = item.id === kit
          return (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={selected}
              className="kit-card"
              onClick={() => saveKit(item.id as KitId)}
            >
              <KitPoster kit={item.id} />
              <span className="sr-only">{item.label}, {item.maker}</span>
            </button>
          )
        })}
        slidesPerView="auto"
        slideClassName="kit-slide"
        spaceBetween={36}
        loop={false}
        activeIndex={index}
        onActiveIndexChange={(next) => saveKit(KITS[next].id)}
      />
    </div>
  )
}
