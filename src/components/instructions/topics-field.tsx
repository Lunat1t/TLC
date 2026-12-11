"use client"

import { useState } from "react"

/** Готовые темы: учитель нажимает на нужные вместо ручного ввода через запятую. */
export const TOPIC_PRESETS = ["Машины", "Роботы", "Вентиляторы", "Животные", "Механизмы", "Игры"]

const MAX_TOPICS = 12
const MAX_LENGTH = 40

/** Темы кнопками: нажми, чтобы добавить или убрать; своя тема вводится в поле и добавляется Enter. В форму уходит JSON-список в поле `topics`. */
export function TopicsField({ initial = [], suggestions = [] }: { initial?: string[]; suggestions?: string[] }) {
  const [selected, setSelected] = useState<string[]>(initial)
  const [draft, setDraft] = useState("")
  const options = [...new Set([...TOPIC_PRESETS, ...suggestions, ...selected])]

  function toggle(name: string) {
    setSelected((list) => list.includes(name) ? list.filter((item) => item !== name) : list.length < MAX_TOPICS ? [...list, name] : list)
  }
  function addDraft() {
    const name = draft.trim().slice(0, MAX_LENGTH)
    if (name && !selected.includes(name) && selected.length < MAX_TOPICS) setSelected([...selected, name])
    setDraft("")
  }

  return (
    <div className="topics-field" role="group" aria-label="Темы">
      <span className="topics-field-label">Темы</span>
      <input type="hidden" name="topics" value={JSON.stringify(selected)} />
      <div className="topics-field-chips">
        {options.map((name) => (
          <button key={name} type="button" className="topics-field-chip" aria-pressed={selected.includes(name)} onClick={() => toggle(name)}>{name}</button>
        ))}
      </div>
      <input
        value={draft}
        maxLength={MAX_LENGTH}
        placeholder="Своя тема, Enter"
        aria-label="Своя тема"
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addDraft() } }}
        onBlur={addDraft}
      />
    </div>
  )
}
