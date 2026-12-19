"use client"

import { useEffect, useRef } from "react"
import { createPortal } from "react-dom"
import { X } from "lucide-react"
import { IdCard, type IdCardData } from "./id-card"
import type { IdCardEditor } from "./use-id-card-editor"

/** Окно с ID-картой. Закрывается крестиком, Esc и нажатием мимо карты. Правка идёт значками прямо на карте. */
export function IdCardDialog({ data, editor, onClose }: { data: IdCardData; editor?: IdCardEditor; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("keydown", onKey)
      opener?.focus?.()
    }
  }, [onClose])

  if (typeof document === "undefined") return null

  return createPortal(
    <div className="idc-dialog" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="idc-dialog-body" role="dialog" aria-modal="true" aria-label="ID-карта">
        <button ref={closeRef} type="button" className="idc-close" aria-label="Закрыть" onClick={onClose}>
          <X size={26} aria-hidden="true" />
        </button>
        <IdCard data={data} editor={editor} />
      </div>
    </div>,
    document.body
  )
}
