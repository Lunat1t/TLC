"use client"

import { useEffect, useState } from "react"
import { Carousel_001 } from "@/components/ui/skiper-ui/skiper47"
import { KITS, type KitId } from "@/lib/kits"
import { KitPoster } from "./kit-poster"
import { saveKit, useKit } from "./use-kit"
import "./kit-selector.css"

// Swiper замыкает ленту только когда слайдов заметно больше, чем видно на экране: пяти мало, поэтому два круга.
const LOOP = [...KITS, ...KITS]

/**
 * Центр главного экрана: карусель постеров наборов (Skiper UI 47, coverflow). Выбранный набор стоит по центру
 * и подсвечен, фон страницы берёт его оттенок. Выбор: свайп, клик по соседнему постеру, стрелки.
 */
export function KitSelector() {
  const kit = useKit()
  const index = Math.max(0, KITS.findIndex((item) => item.id === kit))

  // Номер слайда в удвоенной ленте: по нему виден и набор, и круг.
  const [slide, setSlide] = useState(index)
  useEffect(() => {
    setSlide((current) => (current % KITS.length === index ? current : index))
  }, [index])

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
        items={LOOP.map((item, position) => {
          const selected = item.id === kit
          // Второй круг — копии: клавиатура и диктор видят только пять карточек текущего круга.
          const copy = Math.floor(position / KITS.length) !== Math.floor(slide / KITS.length)
          return (
            <button
              key={position}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-hidden={copy || undefined}
              tabIndex={copy ? -1 : undefined}
              className="kit-card"
              onClick={(event) => {
                // Клики/тапы по слайдам ведёт Swiper (slideToClickedSlide), чтобы не дублировать slideToLoop;
                // здесь обрабатываем только активацию с клавиатуры (Enter/Space, detail === 0).
                if (event.detail === 0) {
                  setSlide(position)
                  saveKit(item.id as KitId)
                }
              }}
            >
              <KitPoster kit={item.id} />
              <span className="sr-only">{item.label}, {item.maker}</span>
            </button>
          )
        })}
        slidesPerView="auto"
        slideClassName="kit-slide"
        spaceBetween={36}
        loop
        activeIndex={slide}
        onActiveIndexChange={(next) => { setSlide(next); saveKit(LOOP[next].id) }}
      />
    </div>
  )
}
