"use client"

import { useId, useState } from "react"
import { X } from "lucide-react"

/** Готовые теги: подсказываются при вводе, чтобы не печатать их заново. */
export const TOPIC_PRESETS = ["Машины", "Роботы", "Вентиляторы", "Животные", "Механизмы", "Игры"]

const MAX_TOPICS = 12
const MAX_LENGTH = 40

/** Теги: выбранные видны кнопками с крестиком, новый вводится в поле (подсказки из каталога) и добавляется Enter. В форму уходит JSON-список в поле `topics`. */
export function TopicsField({ initial = [], suggestions = [] }: { initial?: string[]; suggestions?: string[] }) {
  const [selected, setSelected] = useState<string[]>(initial)
  const [draft, setDraft] = useState("")
  const listId = useId()
  const options = [...new Set([...TOPIC_PRESETS, ...suggestions])].filter((name) => !selected.includes(name))

  function addDraft() {
    const name = draft.trim().slice(0, MAX_LENGTH)
    if (name && !selected.includes(name) && selected.length < MAX_TOPICS) setSelected([...selected, name])
    setDraft("")
  }

  return (
    <div className="topics-field" role="group" aria-label="Теги">
      <span className="topics-field-label">Теги</span>
      <input type="hidden" name="topics" value={JSON.stringify(selected)} />
      <input
        value={draft}
        maxLength={MAX_LENGTH}
        list={listId}
        placeholder="Добавить тег, Enter"
        aria-label="Добавить тег"
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addDraft() } }}
        onBlur={addDraft}
      />
      <datalist id={listId}>{options.map((name) => <option key={name} value={name} />)}</datalist>
      {selected.length > 0 && <div className="topics-field-chips">
        {selected.map((name) => (
          <button key={name} type="button" className="topics-field-chip" aria-pressed="true" aria-label={`Убрать тег ${name}`} onClick={() => setSelected(selected.filter((item) => item !== name))}>{name}<X size={12} aria-hidden="true" /></button>
        ))}
      </div>}
    </div>
  )
}
