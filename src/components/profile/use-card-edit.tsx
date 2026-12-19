"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import type { CardColorId } from "@/lib/id-card-colors"
import type { IdCardEditor } from "./use-id-card-editor"

type Outcome = { text: string; error: boolean } | null

export type CardEdit = {
  busy: boolean
  message: Outcome
  /** Имя: черновик и режим ввода (открывается карандашом у имени). */
  nameOpen: boolean
  name: string
  setName: (value: string) => void
  openName: () => void
  cancelName: () => void
  saveName: () => void
  /** Аватарка: выбор файла и удаление. */
  openPicker: () => void
  removePhoto: () => void
  /** Цвет карты (кружки в шапке). */
  colorsOpen: boolean
  toggleColors: () => void
  setColor: (id: CardColorId) => void
  /** Скрытое поле выбора файла: рисуется один раз рядом с картой. */
  fileInput: ReactNode
}

/** Состояние правки карты: каждая правка сохраняется сразу и показывает короткое сообщение об итоге. */
export function useCardEdit(nickname: string, editor: IdCardEditor | undefined): CardEdit {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<Outcome>(null)
  const [nameOpen, setNameOpen] = useState(false)
  const [name, setName] = useState(nickname)
  const [colorsOpen, setColorsOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!nameOpen) setName(nickname)
  }, [nickname, nameOpen])

  async function run(task: () => Promise<string | null>, done: string): Promise<boolean> {
    if (busy) return false
    setBusy(true)
    setMessage(null)
    const error = await task()
    setMessage(error ? { text: error, error: true } : { text: done, error: false })
    setBusy(false)
    return !error
  }

  return {
    busy,
    message,
    nameOpen,
    name,
    setName,
    openName: () => {
      setName(nickname)
      setNameOpen(true)
      setColorsOpen(false)
    },
    cancelName: () => setNameOpen(false),
    saveName: () => {
      if (!editor) return
      const next = name.trim()
      if (!next || next === nickname.trim()) {
        setNameOpen(false)
        return
      }
      void run(() => editor.rename(next), "Имя сохранено.").then((ok) => ok && setNameOpen(false))
    },
    openPicker: () => fileRef.current?.click(),
    removePhoto: () => editor && void run(editor.removePhoto, "Фото убрано."),
    colorsOpen,
    toggleColors: () => {
      setColorsOpen((v) => !v)
      setNameOpen(false)
    },
    setColor: (id) => editor && void run(() => editor.setCardColor(id), "Цвет сохранён."),
    fileInput: editor ? (
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ""
          if (file) void run(() => editor.setPhoto(file), "Фото сохранено.")
        }}
      />
    ) : null,
  }
}
