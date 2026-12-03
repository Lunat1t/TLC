"use client"

import { useState } from "react"
import { Check } from "lucide-react"
import { SKINS, type SkinId } from "@/lib/skins"
import { useWorkspaceSettings } from "./workspace-settings"
import "./skin-picker.css"

// Каждая папка красится своей темой через data-skin, поэтому превью
// всегда совпадает с тем, что ученик увидит после выбора.
export function SkinPicker() {
  const { settings, ready, save } = useWorkspaceSettings()
  const [error, setError] = useState("")

  async function choose(skin: SkinId) {
    if (skin === settings.skin) return
    setError("")
    try {
      await save({ skin })
    } catch {
      setError("Не удалось сохранить тему. Проверьте интернет и попробуйте ещё раз.")
    }
  }

  return (
    <div className="skin-picker">
      <p className="skin-picker-note">Цвета меняются на всех страницах, кроме редактора программ.</p>
      <div className="skin-picker-grid" role="group" aria-label="Цвет оформления">
        {SKINS.map((skin) => {
          const selected = settings.skin === skin.id
          return (
            <button
              key={skin.id}
              type="button"
              className="skin-folder"
              data-skin={skin.id}
              aria-pressed={selected}
              disabled={!ready}
              onClick={() => void choose(skin.id)}
            >
              <span className="skin-folder-back" aria-hidden="true" />
              <span className="skin-folder-sheet" aria-hidden="true" />
              <span className="skin-folder-front">
                <span className="skin-folder-name">{skin.label}</span>
                {selected && (
                  <span className="skin-folder-check" aria-hidden="true">
                    <Check size={16} strokeWidth={3} />
                  </span>
                )}
              </span>
            </button>
          )
        })}
      </div>
      {error && (
        <p className="skin-picker-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
