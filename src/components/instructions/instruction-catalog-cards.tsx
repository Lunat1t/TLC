"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { ChevronLeft, ChevronRight, Maximize2, Plus, X } from "lucide-react"
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react"
import { useAccess } from "@/components/auth/access-provider"
import { topicHue } from "@/lib/instructions/topic-edit"
import { driveDownloadPath } from "@/lib/instructions/drive-links"
import { cardCode, catalogCoverUrl } from "@/lib/instructions/card-cover"
import { InstructionCardFace } from "./instruction-card-face"
import { CoverArt } from "./cover-art"
import { TopicsField } from "./topics-field"
import type { CatalogCard } from "@/lib/instructions/types"
import "./instruction-catalog-admin.css"

type EditorData = {
  id: string
  title: string
  summary: string
  kit: "spike" | "ev3"
  topics: string[]
  fileId: string
  coverUrl: string | null
}

type CatalogProps = {
  items: CatalogCard[]
  nextCursor: string | null
  kit: string
  query: string
  /** Выбранный тег: нужен, чтобы следующие страницы тоже были с этим тегом. */
  topic?: string
  totalCount: number | null
  /** Тариф Free: карточки видны, но читать и скачивать PDF нельзя. */
  previewOnly?: boolean
  /** Не вошёл в аккаунт: вместо тарифа предлагаем войти или зарегистрироваться. */
  guest?: boolean
}

export function InstructionCatalogCards({ items, nextCursor, kit, query, topic = "", totalCount, previewOnly = false, guest = false }: CatalogProps) {
  const router = useRouter()
  const { canPublishCatalog, ready } = useAccess()
  const [cards, setCards] = useState(items)
  const [cursor, setCursor] = useState(nextCursor)
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreError, setMoreError] = useState("")

  useEffect(() => {
    setCards(items)
    setCursor(nextCursor)
    setMoreError("")
  }, [items, nextCursor])

  async function loadMore() {
    if (!cursor || loadingMore) return
    setLoadingMore(true)
    setMoreError("")
    try {
      const params = new URLSearchParams({ cursor })
      if (kit) params.set("kit", kit)
      if (query) params.set("q", query)
      if (topic) params.set("topic", topic)
      const response = await fetch("/api/instructions?" + params.toString(), { cache: "no-store" })
      const body = await response.json()
      if (!response.ok || !Array.isArray(body.items)) {
        throw new Error(body.error?.message || "Не удалось загрузить следующие инструкции.")
      }
      setCards((previous) => {
        const seen = new Set(previous.map((item) => item.id))
        return [...previous, ...((body.items as CatalogCard[]).filter((item) => !seen.has(item.id)))]
      })
      setCursor(typeof body.nextCursor === "string" ? body.nextCursor : null)
    } catch (cause) {
      setMoreError(cause instanceof Error ? cause.message : "Не удалось загрузить инструкции.")
    } finally {
      setLoadingMore(false)
    }
  }
  // Лента листается вбок: колесо мыши двигает её по горизонтали, у правого края подгружаются следующие карточки.
  const stripRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const strip = stripRef.current
    if (!strip) return
    const wheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || strip.scrollWidth <= strip.clientWidth) return
      event.preventDefault()
      strip.scrollLeft += event.deltaY
    }
    strip.addEventListener("wheel", wheel, { passive: false })
    return () => strip.removeEventListener("wheel", wheel)
  }, [])
  function nearEnd() {
    const strip = stripRef.current
    if (strip && cursor && strip.scrollWidth - strip.scrollLeft - strip.clientWidth < 700) void loadMore()
  }
  // Лента ещё не заполнила экран (широкий экран): подгружаем дальше, не дожидаясь прокрутки.
  useEffect(() => {
    if (!moreError) nearEnd()
  }, [cards, cursor]) // eslint-disable-line react-hooks/exhaustive-deps
  const [selected, setSelected] = useState<CatalogCard | null>(null)
  const [editor, setEditor] = useState<EditorData | null>(null)
  const [loadingId, setLoadingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")

  const triggerRefs = useRef(new Map<string, HTMLButtonElement>())
  const closeRef = useRef<HTMLButtonElement | null>(null)
  const lastOpenRef = useRef<string | null>(null)
  const selectedIndex = selected ? cards.findIndex((card) => card.id === selected.id) : -1

  function openCard(item: CatalogCard) {
    setError("")
    lastOpenRef.current = item.id
    setSelected(item)
  }

  // Листаем загруженные карточки по кругу, как страницы альбома.
  function showRelative(offset: number) {
    if (cards.length === 0) return
    const base = selectedIndex >= 0 ? selectedIndex : 0
    const next = cards[(base + offset + cards.length) % cards.length]
    if (next) { setError(""); lastOpenRef.current = next.id; setSelected(next) }
  }

  useEffect(() => {
    if (!selected && !editor) return
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !saving) {
        if (editor) setEditor(null)
        else setSelected(null)
      } else if (selected && !editor && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
        event.preventDefault()
        showRelative(event.key === "ArrowLeft" ? -1 : 1)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  // Окно открыто — страница под ним не прокручивается; после закрытия фокус возвращается на карточку.
  const isOpen = selected !== null
  useEffect(() => {
    if (!isOpen) {
      const id = lastOpenRef.current
      lastOpenRef.current = null
      if (id) triggerRefs.current.get(id)?.focus()
      return
    }
    closeRef.current?.focus()
    const previous = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => { document.body.style.overflow = previous }
  }, [isOpen])

  async function editCard(id: string) {
    setError(""); setNotice(""); setLoadingId(id)
    try {
      const response = await fetch(`/api/admin/instructions/${encodeURIComponent(id)}`, { cache: "no-store" })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error?.message || "Не удалось загрузить карточку.")
      setEditor({
        id: body.instruction.id, title: body.instruction.title, summary: body.instruction.summary || "",
        kit: body.instruction.kit, topics: body.instruction.topics || [], fileId: body.fileId || "", coverUrl: body.coverUrl || null,
      })
      setSelected(null)
      return true
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не удалось загрузить карточку.")
      return false
    }
    finally { setLoadingId(null) }
  }

  async function saveCard(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editor) return
    const form = new FormData(event.currentTarget)
    setSaving(true); setError(""); setNotice("")
    try {
      const response = await fetch(`/api/admin/instructions/${encodeURIComponent(editor.id)}`, { method: "PATCH", body: form })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error?.message || "Не удалось сохранить карточку.")
      setEditor(null)
      setNotice("Изменения карточки сохранены.")
      router.refresh()
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Не удалось сохранить карточку.") }
    finally { setSaving(false) }
  }

  return <>
    {ready && canPublishCatalog && <Link href="/admin/instructions/drive" className="instruction-add">
      <Plus size={18} aria-hidden="true" />
      Добавить инструкцию
    </Link>}
    {notice && <p className="instruction-admin-notice" role="status">{notice}</p>}
    {error && !editor && !selected && <p className="instruction-admin-error" role="alert">{error}</p>}
    <div ref={stripRef} onScroll={nearEnd} className="instruction-grid instruction-strip">
      {cards.map((item, index) => {
        const coverUrl = catalogCoverUrl(item)
        const code = cardCode(item)
        const content = <InstructionCardFace
          title={item.title}
          kit={item.kit}
          coverUrl={coverUrl}
          eager={index < 2}
          priority={index === 0}
          meta={<><strong>{code ? "№ " + code : item.kit === "spike" ? "SPIKE Prime" : "LEGO EV3"}</strong><span>{item.hasPdf ? "PDF" : "Сборка"}</span></>}
        />
        return <div className="instruction-admin-shell" key={item.id}>
          <button
            type="button"
            className="instruction-card"
            ref={(element) => { if (element) triggerRefs.current.set(item.id, element); else triggerRefs.current.delete(item.id) }}
            onClick={() => openCard(item)}
            aria-label={`Открыть инструкцию: ${item.title}`}
          >
            {content}
            <span className="instruction-card-expand" aria-hidden="true"><Maximize2 size={14} /></span>
          </button>
        </div>
      })}
    </div>
    <footer className="instruction-catalog-pagination">
      {moreError && <p role="alert" className="instruction-admin-error">{moreError}</p>}
      {moreError && cursor && <button type="button" className="instruction-load-more" onClick={() => void loadMore()} disabled={loadingMore}>Повторить</button>}
    </footer>

    {selected && (() => {
      const downloadUrl = driveDownloadPath(selected.slug, selected.hasPdf)
      const coverUrl = catalogCoverUrl(selected)
      return <div className="instruction-admin-backdrop instruction-card-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setSelected(null) }}>
        <section className="instruction-card-dialog" role="dialog" aria-modal="true" aria-labelledby="instruction-card-dialog-title">
          <button ref={closeRef} type="button" className="instruction-card-dialog-close" onClick={() => setSelected(null)} aria-label="Закрыть"><X size={18} aria-hidden="true" /></button>
          <div className="instruction-card-dialog-cover">
            <span className="instruction-modal-placeholder"><CoverArt seed={selected.title} large /></span>
            {coverUrl && <img src={coverUrl} alt={selected.title} onError={(event) => { event.currentTarget.style.display = "none" }} />}
          </div>
          <div className="instruction-card-dialog-content">
            <span className="instruction-card-dialog-kit">{selected.kit === "spike" ? "SPIKE Prime" : "LEGO EV3"}</span>
            <h2 id="instruction-card-dialog-title">{selected.title}</h2>
            {selected.summary && <p className="instruction-card-dialog-summary">{selected.summary}</p>}
            {selected.topics.length > 0 && <p className="instruction-topic-tags">{selected.topics.map((name) => <span key={name} className="instruction-topic-tag" style={{ "--h": topicHue(name) } as CSSProperties}>#{name}</span>)}</p>}
            {error && <p className="instruction-admin-error" role="alert">{error}</p>}
            <div className="instruction-card-dialog-actions">
              {previewOnly && guest
                ? <><a href="/login?next=/instructions">Войти</a><a href="/register">Регистрация</a></>
                : previewOnly
                ? <><a href="/billing">Оформить подписку</a><a href="/join">У меня есть код школы</a></>
                : downloadUrl
                  ? <><a href={`/instructions/${selected.slug}/read`}>Читать инструкцию</a><a href={downloadUrl} rel="noreferrer" referrerPolicy="no-referrer">Скачать PDF</a></>
                  : <button type="button" disabled>PDF недоступен</button>}
              {ready && canPublishCatalog && <button type="button" className="instruction-card-edit-action" onClick={() => void editCard(selected.id)} disabled={loadingId === selected.id}>
                {loadingId === selected.id ? "Открываю…" : "Изменить"}
              </button>}
            </div>
            {cards.length > 1 && <nav className="instruction-card-dialog-nav" aria-label="Другие инструкции">
              <button type="button" onClick={() => showRelative(-1)} aria-label="Предыдущая инструкция"><ChevronLeft size={20} aria-hidden="true" /></button>
              <span>{selectedIndex + 1} / {cards.length}</span>
              <button type="button" onClick={() => showRelative(1)} aria-label="Следующая инструкция"><ChevronRight size={20} aria-hidden="true" /></button>
            </nav>}
          </div>
        </section>
      </div>
    })()}

    {editor && <div className="instruction-admin-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setEditor(null) }}>
      <section className="instruction-admin-dialog" role="dialog" aria-modal="true" aria-labelledby="instruction-admin-title">
        <header className="instruction-admin-dialog-heading">
          <h2 id="instruction-admin-title">{editor.id ? "Изменить инструкцию" : "Добавить инструкцию"}</h2>
          <button type="button" onClick={() => setEditor(null)} disabled={saving} aria-label="Закрыть">×</button>
        </header>
        <form className="instruction-admin-form" onSubmit={saveCard}>
          <label>Название<input name="title" defaultValue={editor.title} required maxLength={120} placeholder="Например, LEGO SPIKE 0297" /></label>
          <TopicsField key={editor.id} initial={editor.topics} suggestions={cards.flatMap((card) => card.topics)} />
          <details className="instruction-admin-more">
            <summary>Файл, обложка и описание</summary>
            <label>Набор LEGO<select name="kit" defaultValue={editor.kit}><option value="spike">SPIKE Prime</option><option value="ev3">LEGO EV3</option></select></label>
            <label>Описание<textarea name="summary" defaultValue={editor.summary} maxLength={1000} rows={2} placeholder="Коротко опишите модель" /></label>
            <label>Ссылка на PDF в Google Drive<input name="url" type="url" defaultValue={editor.fileId ? `https://drive.google.com/file/d/${editor.fileId}/view` : ""} placeholder="https://drive.google.com/file/d/…/view" /></label>
            {editor.coverUrl && <div className="instruction-admin-current-cover"><img src={editor.coverUrl} alt="Текущая обложка" /></div>}
            <label>Новая обложка<input name="cover" type="file" accept="image/jpeg,image/png,image/webp" /></label>
            <label className="instruction-admin-rights"><input type="checkbox" name="rights" /><span>Подтверждаю право на публикацию (нужно, только если меняете PDF или обложку).</span></label>
          </details>
          {error && <p className="instruction-admin-error" role="alert">{error}</p>}
          <footer><button type="button" className="instruction-admin-cancel" onClick={() => setEditor(null)} disabled={saving}>Отмена</button><button type="submit" disabled={saving}>{saving ? "Сохраняю…" : "Сохранить"}</button></footer>
        </form>
      </section>
    </div>}
  </>
}
