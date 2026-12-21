"use client"

import Link from "next/link"
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react"
import { LayoutGrid, Play } from "lucide-react"
import { kitInfo, kitLessonHref, type KitId } from "@/lib/kits"
import { KIT_RECENT_KEY, kitsByMaker, parseRecent, pushRecent, shelfKits } from "@/lib/kit-shelf"
import { saveKit, useKit } from "./use-kit"
import "./kit-selector.css"

const kitColor = (id: KitId) => ({ "--kit-c": `var(--bs-kit-${id})` }) as CSSProperties

/** Заглушка вместо постера: цвет набора и название. Настоящие обложки появятся позже. */
function KitCover({ kit, className }: { kit: KitId; className: string }) {
  return (
    <span className={className} style={kitColor(kit)} aria-hidden="true">
      <span>{kitInfo(kit).label}</span>
    </span>
  )
}

/**
 * Центр главного экрана в духе домашнего экрана консоли: сверху ряд плиток наборов (последний запущенный первым),
 * под ним большой экран выбранного набора. Плитка «Все наборы» в конце ряда открывает сетку всех видов.
 * Фон страницы берёт оттенок выбранного набора.
 */
export function KitSelector() {
  const kit = useKit()
  const info = kitInfo(kit)
  const [recent, setRecent] = useState<KitId[]>([])
  const [view, setView] = useState<"kit" | "all">("kit")
  const shelfRef = useRef<HTMLDivElement>(null)
  const shelf = shelfKits(recent, kit)

  useEffect(() => {
    try { setRecent(parseRecent(localStorage.getItem(KIT_RECENT_KEY))) } catch { /* без памяти просто порядок реестра */ }
  }, [])

  useEffect(() => {
    const root = document.documentElement
    root.dataset.kit = kit
    // Плавная смена фона включается после первой отрисовки, чтобы при открытии не мигал фон по умолчанию.
    const frame = requestAnimationFrame(() => { root.dataset.kitReady = "" })
    return () => { cancelAnimationFrame(frame); delete root.dataset.kit; delete root.dataset.kitReady }
  }, [kit])

  useEffect(() => {
    shelfRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" })
  }, [kit])

  function pick(id: KitId) {
    saveKit(id)
    setView("kit")
  }

  function launch() {
    const next = pushRecent(recent, kit)
    setRecent(next)
    try { localStorage.setItem(KIT_RECENT_KEY, JSON.stringify(next)) } catch { /* порядок просто не запомнится */ }
  }

  // Стрелки двигают выбор по ряду, как на геймпаде.
  function onShelfKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return
    event.preventDefault()
    const at = shelf.indexOf(kit)
    const next = shelf[Math.min(shelf.length - 1, Math.max(0, at + (event.key === "ArrowRight" ? 1 : -1)))]
    pick(next)
    requestAnimationFrame(() => shelfRef.current?.querySelector<HTMLElement>(`[data-kit-id="${next}"]`)?.focus())
  }

  return (
    <div className="kit-home" data-view={view}>
      <div className="kit-shelf-wrap">
        <div ref={shelfRef} className="kit-shelf" role="radiogroup" aria-label="Конструктор" onKeyDown={onShelfKey}>
          {shelf.map((id) => {
            const selected = view === "kit" && id === kit
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={selected}
                tabIndex={id === kit ? 0 : -1}
                data-kit-id={id}
                className="kit-tile"
                onClick={() => pick(id)}
              >
                <KitCover kit={id} className="kit-tile-cover" />
                <span className="sr-only">{kitInfo(id).label}, {kitInfo(id).maker}</span>
              </button>
            )
          })}
        </div>
        <button type="button" className="kit-tile kit-tile-all" aria-pressed={view === "all"} onClick={() => setView(view === "all" ? "kit" : "all")}>
          <LayoutGrid aria-hidden="true" />
          <span>Все наборы</span>
        </button>
      </div>

      {view === "kit" ? (
        <section className="kit-hero" aria-label={info.label}>
          <KitCover kit={kit} className="kit-cover" />
          <div className="kit-info">
            <p className="kit-maker">{info.maker}</p>
            <h1 className="kit-name">{info.label}</h1>
            {info.ready ? (
              <>
                <p className="kit-progress">Здесь будет прогресс по набору: уроки и ранг.</p>
                <Link href={kitLessonHref(kit)} className="kit-start" onClick={launch}>
                  <Play aria-hidden="true" />
                  Начать
                </Link>
              </>
            ) : (
              <>
                <span className="kit-soon">скоро</span>
                <p className="kit-progress">Уроки для этого набора готовятся.</p>
              </>
            )}
          </div>
        </section>
      ) : (
        <section className="kit-library" aria-label="Все наборы">
          {kitsByMaker().map((group) => (
            <div key={group.maker} className="kit-library-group">
              <h2>{group.maker}</h2>
              <div className="kit-library-grid">
                {group.kits.map((item) => (
                  <button key={item.id} type="button" className="kit-library-item" onClick={() => pick(item.id)}>
                    <KitCover kit={item.id} className="kit-library-cover" />
                    <span className="kit-library-name">{item.label}</span>
                    {!item.ready && <span className="kit-soon">скоро</span>}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  )
}
