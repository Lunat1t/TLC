"use client"

import { useEffect, useRef, useState } from "react"
import { Check, Shuffle } from "lucide-react"
import "./play.css"
import { PLAY_MODES, PLAY_MODE_EVENT, readPlayMode, savePlayMode, type PlayModeId } from "@/lib/play-mode"

/** «Смена режима» слева от «Начать урок»: список режимов, выбранный запоминается на устройстве. */
export function ModeSwitch() {
  const [open, setOpen] = useState(false)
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

  return (
    <div className="hud-mode" ref={ref}>
      <button type="button" className="hud-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Shuffle size={20} aria-hidden="true" />
        <span>Смена режима</span>
      </button>
      {open && (
        <div className="hud-mode-list" role="menu" aria-label="Режим игры">
          {PLAY_MODES.map((item) => (
            <button key={item.id} type="button" role="menuitemradio" aria-checked={item.id === mode} className="hud-menu-item" onClick={() => pick(item.id)}>
              <span className="hud-mode-text">
                <strong>{item.title}</strong>
                <small>{item.blurb}</small>
              </span>
              {item.id === mode && <Check size={20} aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
