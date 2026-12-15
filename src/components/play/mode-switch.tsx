"use client"

import { useEffect, useRef, useState } from "react"
import { Check, Compass, Info, Target, Trophy, type LucideIcon } from "lucide-react"
import "./play.css"
import { PLAY_MODES, PLAY_MODE_EVENT, readPlayMode, savePlayMode, type PlayModeId } from "@/lib/play-mode"

const MODE_ICONS: Record<(typeof PLAY_MODES)[number]["icon"], LucideIcon> = { trophy: Trophy, compass: Compass, target: Target }

/** «Смена режима» слева от «Начать урок»: список режимов, выбранный запоминается на устройстве. */
export function ModeSwitch() {
  const [open, setOpen] = useState(false)
  const [hintOpen, setHintOpen] = useState(false)
  const [mode, setMode] = useState<PlayModeId>(PLAY_MODES[0].id)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => setMode(readPlayMode(window.localStorage)), [])
  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent) {
        if (e.key === "Escape") setOpen(false)
      } else if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("pointerdown", close)
    document.addEventListener("keydown", close)
    return () => {
      document.removeEventListener("pointerdown", close)
      document.removeEventListener("keydown", close)
    }
  }, [open])

  function pick(id: PlayModeId) {
    setMode(id)
    savePlayMode(window.localStorage, id)
    window.dispatchEvent(new Event(PLAY_MODE_EVENT))
    setOpen(false)
  }

  const current = PLAY_MODES.find((item) => item.id === mode) ?? PLAY_MODES[0]
  const CurrentIcon = MODE_ICONS[current.icon]

  return (
    <div className="hud-mode" ref={ref} style={{ "--mode-color": current.color } as React.CSSProperties}>
      <button
        type="button"
        className="hud-btn hud-mode-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Режим: ${current.title}. Сменить режим`}
        onClick={() => setOpen((v) => !v)}
      >
        <CurrentIcon size={26} aria-hidden="true" />
        <span>{current.title}</span>
      </button>
      <span
        className="hud-mode-info"
        onMouseEnter={() => setHintOpen(true)}
        onMouseLeave={() => setHintOpen(false)}
      >
        <button
          type="button"
          aria-label={`Что за режим «${current.title}»`}
          aria-expanded={hintOpen}
          onFocus={() => setHintOpen(true)}
          onBlur={() => setHintOpen(false)}
          onClick={() => setHintOpen((v) => !v)}
        >
          <Info size={16} aria-hidden="true" />
        </button>
        {hintOpen && <span className="hud-mode-hint" role="tooltip">{current.hint}</span>}
      </span>
      {open && (
        <div className="hud-mode-list" role="menu" aria-label="Режим игры">
          {PLAY_MODES.map((item) => {
            const Icon = MODE_ICONS[item.icon]
            return (
              <button
                key={item.id}
                type="button"
                role="menuitemradio"
                aria-checked={item.id === mode}
                className="hud-menu-item"
                style={{ "--bs-tile-ink": item.color } as React.CSSProperties}
                onClick={() => pick(item.id)}
              >
                <Icon size={22} aria-hidden="true" />
                <span className="hud-mode-text">
                  <strong>{item.title}</strong>
                  <small>{item.blurb}</small>
                </span>
                {item.id === mode && <Check size={20} aria-hidden="true" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
