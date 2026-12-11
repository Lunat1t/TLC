"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import { X } from "lucide-react"
import { TopicsField } from "./topics-field"
import { RankSelect, RewardFields } from "./rank-picker"
import { DEFAULT_REWARD, type Reward } from "./use-rank-placement"
import "./instruction-catalog-admin.css"

export type EditorData = {
  /** Пустой id — новая инструкция. */
  id: string
  title: string
  summary: string
  kit: "spike" | "ev3"
  topics: string[]
  fileId: string
  coverUrl: string | null
}

export const emptyEditorData: EditorData = { id: "", title: "", summary: "", kit: "spike", topics: [], fileId: "", coverUrl: null }

/** Читает карточку для правки: данные, текущий файл Drive и обложка. */
export async function loadEditorData(id: string): Promise<EditorData> {
  const response = await fetch(`/api/admin/instructions/${encodeURIComponent(id)}`, { cache: "no-store" })
  const body = await response.json()
  if (!response.ok) throw new Error(body.error?.message || "Не удалось загрузить карточку.")
  return {
    id: body.instruction.id, title: body.instruction.title, summary: body.instruction.summary || "",
    kit: body.instruction.kit, topics: body.instruction.topics || [], fileId: body.fileId || "", coverUrl: body.coverUrl || null,
  }
}

/** Место инструкции на карте рангов; передаётся только владельцу. */
export type EditorPlacement = {
  rank: number | null
  reward: Reward
  /** Ставит инструкцию на ранг или (rank = null) убирает с карты. */
  apply: (id: string, kit: "spike" | "ev3", rank: number | null, reward: Reward) => Promise<boolean>
}

type Props = {
  data: EditorData
  placement?: EditorPlacement
  /** Теги всего каталога: предлагаются кнопками рядом с готовыми. */
  suggestions?: string[]
  onClose: () => void
  /** Вызывается после успешного сохранения; окно закрывает родитель. */
  onSaved: (created: boolean) => void
}

/** Одно окно и для новой инструкции, и для правки: учитель всегда видит одну и ту же форму. */
export function InstructionEditorDialog({ data, placement, suggestions = [], onClose, onSaved }: Props) {
  const creating = !data.id
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [rank, setRank] = useState<number | null>(placement?.rank ?? null)
  const [reward, setReward] = useState<Reward>(placement?.reward ?? DEFAULT_REWARD)
  const savingRef = useRef(false)
  savingRef.current = saving

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !savingRef.current) onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setSaving(true); setError("")
    try {
      const response = await fetch(
        creating ? "/api/admin/instructions/link" : `/api/admin/instructions/${encodeURIComponent(data.id)}`,
        { method: creating ? "POST" : "PATCH", body: form },
      )
      const body = await response.json()
      if (!response.ok) throw new Error(body.error?.message || "Не удалось сохранить инструкцию.")
      const id = creating ? (typeof body.instruction === "string" ? body.instruction : body.instruction?.id) : data.id
      const changedPlace = placement && (rank !== placement.rank || (rank !== null && JSON.stringify(reward) !== JSON.stringify(placement.reward)))
      if (changedPlace && id && !(await placement.apply(id, String(form.get("kit")) === "ev3" ? "ev3" : "spike", rank, reward))) {
        throw new Error("Инструкция сохранена, но на карту поставить не удалось. Откройте её и повторите.")
      }
      onSaved(creating)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не удалось сохранить инструкцию.")
    } finally { setSaving(false) }
  }

  return <div className="instruction-admin-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}>
    <section className="instruction-admin-dialog" role="dialog" aria-modal="true" aria-labelledby="instruction-admin-title">
      <header className="instruction-admin-dialog-heading">
        <h2 id="instruction-admin-title">{creating ? "Добавить инструкцию" : "Изменить инструкцию"}</h2>
        <button type="button" onClick={onClose} disabled={saving} aria-label="Закрыть"><X size={20} aria-hidden="true" /></button>
      </header>
      <form className="instruction-admin-form" onSubmit={submit}>
        <label>Название<input name="title" defaultValue={data.title} required maxLength={120} placeholder="Например, LEGO SPIKE 0297" autoFocus /></label>
        {creating && <label>Ссылка на PDF в Google Drive<input name="url" type="url" required placeholder="https://drive.google.com/file/d/…/view" /><small>Доступ «Все, у кого есть ссылка». Превью создастся само.</small></label>}
        <TopicsField initial={data.topics} suggestions={suggestions} />
        {placement && <RankSelect rank={rank} onChange={setRank} />}
        <details className="instruction-admin-more">
          <summary>Ещё: {placement && "награда, "}набор, описание, файл</summary>
          {placement && rank !== null && <div className="ti-reward-field"><span>Награда за сборку</span><RewardFields reward={reward} onChange={setReward} /></div>}
          <label>Набор LEGO<select name="kit" defaultValue={data.kit}><option value="spike">SPIKE Prime</option><option value="ev3">LEGO EV3</option></select></label>
          <label>Описание<textarea name="summary" defaultValue={data.summary} maxLength={1000} rows={2} placeholder="Коротко опишите модель" /></label>
          {!creating && <label>Ссылка на PDF в Google Drive<input name="url" type="url" defaultValue={data.fileId ? `https://drive.google.com/file/d/${data.fileId}/view` : ""} placeholder="https://drive.google.com/file/d/…/view" /></label>}
          {data.coverUrl && <div className="instruction-admin-current-cover"><img src={data.coverUrl} alt="Текущая обложка" /></div>}
          <label>{creating ? "Обложка (JPG, PNG, WebP до 3 МБ)" : "Новая обложка"}<input name="cover" type="file" accept="image/jpeg,image/png,image/webp" /></label>
          {!creating && <label className="instruction-admin-rights"><input type="checkbox" name="rights" /><span>Подтверждаю право на публикацию (нужно, только если меняете PDF или обложку).</span></label>}
        </details>
        {creating && <label className="instruction-admin-rights"><input type="checkbox" name="rights" required /><span>Подтверждаю право на публикацию.</span></label>}
        {error && <p className="instruction-admin-error" role="alert">{error}</p>}
        <footer><button type="button" className="instruction-admin-cancel" onClick={onClose} disabled={saving}>Отмена</button><button type="submit" disabled={saving}>{saving ? "Сохраняю…" : creating ? "Опубликовать" : "Сохранить"}</button></footer>
      </form>
    </section>
  </div>
}
