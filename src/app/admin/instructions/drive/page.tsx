"use client"

import Link from "next/link"
import { useState, type FormEvent } from "react"
import { TopicsField } from "@/components/instructions/topics-field"
import "@/components/instructions/instruction-catalog-admin.css"
import "./drive.css"

export default function InstructionDrivePage() {
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [saving, setSaving] = useState(false)
  const [formKey, setFormKey] = useState(0)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    setError(""); setNotice(""); setSaving(true)
    try {
      const response = await fetch("/api/admin/instructions/link", { method: "POST", body: data })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error?.message || "Не удалось сохранить инструкцию.")
      setNotice("Превью создано, инструкция опубликована в каталоге.")
      form.reset()
      setFormKey((n) => n + 1)
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Не удалось сохранить инструкцию.") }
    finally { setSaving(false) }
  }
  return <main className="teacher-upload-page">
    <Link className="teacher-upload-back" href="/instructions">← К инструкциям</Link>
    <section className="teacher-upload-card">
      <header className="teacher-upload-heading"><h1>Добавить инструкцию</h1><p>PDF в Google Drive с доступом «Все, у кого есть ссылка». Превью создастся само.</p></header>
      <form className="teacher-upload-form" onSubmit={submit}>
        <label className="teacher-upload-field">Название<input name="title" required maxLength={120} placeholder="Например, LEGO SPIKE 0297" /></label>
        <label className="teacher-upload-field">Ссылка на PDF<input name="url" type="url" required placeholder="https://drive.google.com/file/d/…/view" /></label>
        <TopicsField key={formKey} />
        <details className="instruction-admin-more">
          <summary>Набор и своя обложка</summary>
          <label className="teacher-upload-field">Набор LEGO<select name="kit" defaultValue="spike"><option value="spike">SPIKE Prime</option><option value="ev3">LEGO EV3</option></select></label>
          <label className="teacher-upload-field">Обложка (JPG, PNG, WebP до 3 МБ)<input name="cover" type="file" accept="image/jpeg,image/png,image/webp" /></label>
        </details>
        <label className="teacher-upload-rights"><input type="checkbox" name="rights" required /><span>Подтверждаю право на публикацию.</span></label>
        {error && <p className="teacher-upload-error" role="alert">{error}</p>}
        {notice && <p className="teacher-upload-success" role="status">{notice}</p>}
        <button className="teacher-upload-submit" disabled={saving}>{saving ? "Публикую…" : "Опубликовать"}</button>
      </form>
    </section>
  </main>
}
