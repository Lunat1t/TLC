"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react"
import { useRouter } from "next/navigation"
import { createPortal } from "react-dom"
import { Check, Plus, Search, X } from "lucide-react"
import { useAccess } from "@/components/auth/access-provider"
import { SubscriptionGate } from "@/components/billing/subscription-gate"
import { catalogCoverUrl, cardCode } from "@/lib/instructions/card-cover"
import { applyTopicChange, cleanTopic, countTopics, filterManagerCards, NO_TOPIC, topicHue } from "@/lib/instructions/topic-edit"
import type { CatalogCard } from "@/lib/instructions/types"
import { ROADMAP_TIER_NUMERALS } from "@/lib/roadmap"
import { rankNames } from "@/lib/student-level"
import { TOPIC_PRESETS } from "./topics-field"
import { InstructionEditorDialog, emptyEditorData, loadEditorData, type EditorData, type EditorPlacement } from "./instruction-editor"
import { CoverArt } from "./cover-art"
import { DEFAULT_REWARD, useRankPlacement } from "./use-rank-placement"
import "@/components/roadmap/roadmap.css"
import "./teacher-instructions.css"

const PAGE = 60
const KITS = [{ id: "", label: "Все" }, { id: "spike", label: "SPIKE" }, { id: "ev3", label: "EV3" }] as const

/** Панель раздела (набор, поиск, «Добавить») живёт в HUD между «Назад» и «Домой», как панель каталога у ученика. */
function HudBar({ kit, onKit, query, onQuery, onAdd }: {
  kit: string; onKit: (kit: "" | "spike" | "ev3") => void; query: string; onQuery: (value: string) => void; onAdd: () => void
}) {
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useEffect(() => setSlot(document.getElementById("hud-slot")), [])
  if (!slot) return null
  return createPortal(
    <div className="instruction-toolbar instruction-hud-bar ti-hud-bar">
      <nav className="instruction-chips" aria-label="Набор">
        {KITS.map((item) => <button key={item.id} type="button" className="instruction-chip" aria-current={kit === item.id ? "page" : undefined} onClick={() => onKit(item.id)}>{item.label}</button>)}
      </nav>
      <label className="instruction-search">
        <input type="search" value={query} onChange={(event) => onQuery(event.target.value)} placeholder="Название, номер или тег" aria-label="Поиск инструкции" />
        <Search size={18} aria-hidden="true" />
      </label>
      <button type="button" className="instruction-chip ti-hud-add" onClick={onAdd}><Plus size={16} aria-hidden="true" />Добавить</button>
    </div>,
    slot
  )
}

/** Раздел «Инструкции» учителя: найти карточку, нажать на неё и поправить всё в одном окне. Теги и ранг сразу у многих — через выбор галочками. */
export function TeacherInstructions({ initialKit }: { initialKit?: string }) {
  const router = useRouter()
  const { ready, userId, role, isAdmin, canPublishCatalog } = useAccess()
  const allowed = Boolean(userId && (role === "teacher" || isAdmin))
  // Карту рангов правит только владелец, сервер проверяет то же самое.
  const mapEditor = Boolean(isAdmin)

  const [cards, setCards] = useState<CatalogCard[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [busy, setBusy] = useState(false)
  const [query, setQuery] = useState("")
  const [kit, setKit] = useState<"" | "spike" | "ev3">(initialKit === "spike" || initialKit === "ev3" ? initialKit : "")
  const [topic, setTopic] = useState("")
  const [rank, setRank] = useState("")
  const [limit, setLimit] = useState(PAGE)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [editor, setEditor] = useState<{ data: EditorData; placement?: EditorPlacement } | null>(null)
  const [openingId, setOpeningId] = useState<string | null>(null)
  const noticeTimer = useRef<number | undefined>(undefined)
  const placement = useRankPlacement(ready && allowed && canPublishCatalog && mapEditor)

  useEffect(() => {
    if (ready && !allowed) router.replace(userId ? "/dashboard" : "/login?next=/teacher/instructions")
  }, [allowed, ready, router, userId])

  const load = useCallback(async () => {
    setLoading(true); setError("")
    try {
      const response = await fetch("/api/admin/instructions", { cache: "no-store" })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error?.message || "Не удалось загрузить инструкции.")
      setCards(body.items as CatalogCard[])
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не удалось загрузить инструкции.")
    } finally { setLoading(false) }
  }, [])
  useEffect(() => { if (ready && allowed && canPublishCatalog) void load() }, [allowed, canPublishCatalog, load, ready])
  useEffect(() => () => window.clearTimeout(noticeTimer.current), [])

  function say(text: string) {
    setNotice(text)
    window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(""), 5000)
  }

  const allTopics = useMemo(() => countTopics(cards), [cards])
  const suggestions = useMemo(() => allTopics.map((item) => item.name), [allTopics])
  const untagged = useMemo(() => cards.filter((card) => card.topics.length === 0).length, [cards])
  const visible = useMemo(() => {
    const found = filterManagerCards(cards, { query, kit, topic })
    if (!mapEditor || rank === "") return found
    if (rank === "none") return found.filter((card) => !placement.byInstruction.has(card.id))
    return found.filter((card) => placement.byInstruction.get(card.id)?.rankIndex === Number(rank))
  }, [cards, query, kit, topic, mapEditor, rank, placement.byInstruction])
  const rankCounts = useMemo(() => {
    const counts = Array<number>(rankNames.length).fill(0)
    let none = 0
    for (const card of filterManagerCards(cards, { query: "", kit, topic: "" })) {
      const placed = placement.byInstruction.get(card.id)
      if (placed) counts[placed.rankIndex]++; else none++
    }
    return { counts, none }
  }, [cards, kit, placement.byInstruction])
  const shown = visible.slice(0, limit)
  useEffect(() => setLimit(PAGE), [query, kit, topic, rank])

  /** Меняет теги у карточек на сервере и сразу на экране: список заново не грузим. */
  async function changeTopics(ids: string[], add: string[], remove: string[], done: string) {
    if (ids.length === 0 || busy) return false
    setBusy(true); setError("")
    try {
      const response = await fetch("/api/admin/instructions/topics", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids, add, remove }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error?.message || "Не удалось сохранить теги.")
      const changed = new Set(ids)
      setCards((list) => list.map((card) => changed.has(card.id) ? { ...card, topics: applyTopicChange(card.topics, add, remove) } : card))
      say(done)
      return true
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не удалось сохранить теги.")
      return false
    } finally { setBusy(false) }
  }

  const placementFor = (id: string): EditorPlacement | undefined => {
    if (!mapEditor) return undefined
    const placed = placement.byInstruction.get(id)
    return {
      rank: placed?.rankIndex ?? null,
      reward: placed ? { mechanics: placed.mechanicsPoints, logic: placed.logicPoints, creativity: placed.creativityPoints } : DEFAULT_REWARD,
      apply: (cardId, cardKit, nextRank, reward) => nextRank === null ? placement.remove(cardId) : placement.place(cardId, cardKit, nextRank, reward),
    }
  }

  async function openEditor(id: string) {
    setError(""); setOpeningId(id)
    try { setEditor({ data: await loadEditorData(id), placement: placementFor(id) }) }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Не удалось загрузить карточку.") }
    finally { setOpeningId(null) }
  }

  function togglePick(id: string) {
    setPicked((current) => {
      const next = new Set(current)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }
  const allPicked = visible.length > 0 && visible.every((card) => picked.has(card.id))
  function pickAll() {
    setPicked((current) => {
      const next = new Set(current)
      for (const card of visible) { if (allPicked) next.delete(card.id); else next.add(card.id) }
      return next
    })
  }

  if (!ready || !allowed) {
    return <main className="rm-page"><div className="rm-shell ti-shell"><div className="rm-empty" role="status">Проверяем доступ…</div></div></main>
  }
  if (!canPublishCatalog) {
    return <main className="rm-page">
      <SubscriptionGate title="Инструкции учителя" description="Менять инструкции и теги могут учителя школы с подпиской Pro." userId={userId} nextPath="/teacher/instructions" />
    </main>
  }

  const pickedCards = cards.filter((card) => picked.has(card.id))
  const pickedIds = pickedCards.map((card) => card.id)
  const topicName = topic && topic !== NO_TOPIC ? topic : ""
  const problem = error || placement.error

  return <main className="ti-page">
    <div className="ti-shell" data-bulk={pickedIds.length > 0 || undefined}>
      <h1 className="ti-sr-title">Инструкции</h1>
      <HudBar kit={kit} onKit={setKit} query={query} onQuery={setQuery} onAdd={() => setEditor({ data: { ...emptyEditorData }, placement: placementFor("") })} />

      {notice && <p className="ti-notice" role="status"><Check size={16} aria-hidden="true" />{notice}</p>}
      {problem && <p className="ti-error" role="alert">{problem}</p>}
      {placement.migrationPending && <p className="ti-error" role="status">Карта рангов не настроена: нужна миграция <code>20261123120000_roadmap_cards.sql</code>.</p>}

      <div className="ti-body">
        <aside className="ti-tags" aria-label="Фильтры">
          <div className="ti-tag-list">
            <button type="button" aria-pressed={topic === ""} onClick={() => setTopic("")}>Все теги<span>{cards.length}</span></button>
            <button type="button" aria-pressed={topic === NO_TOPIC} onClick={() => setTopic(NO_TOPIC)}>Без тегов<span>{untagged}</span></button>
            {allTopics.map((item) => <button key={item.name} type="button" aria-pressed={topic === item.name} onClick={() => setTopic(topic === item.name ? "" : item.name)}><span className="ti-tag-name"><i className="ti-hash" style={{ "--h": topicHue(item.name) } as CSSProperties}>#</i>{item.name}</span><span>{item.count}</span></button>)}
          </div>
          {topicName && <TopicManager
            key={topicName}
            name={topicName}
            count={allTopics.find((item) => item.name === topicName)?.count ?? 0}
            busy={busy}
            existing={suggestions}
            onRename={async (next) => {
              const ids = cards.filter((card) => card.topics.includes(topicName)).map((card) => card.id)
              if (await changeTopics(ids, [next], [topicName], `Тег «${topicName}» теперь «${next}».`)) setTopic(next)
            }}
            onDelete={async () => {
              const ids = cards.filter((card) => card.topics.includes(topicName)).map((card) => card.id)
              if (await changeTopics(ids, [], [topicName], `Тег «${topicName}» убран у ${ids.length} карточек.`)) setTopic("")
            }}
          />}
          {mapEditor && <div className="ti-ranks-block">
            <h2>Ранг на карте</h2>
            <div className="ti-ranks" role="group" aria-label="Ранг">
              {rankNames.map((name, index) => <button key={name} type="button" title={name} aria-label={`${name}: ${rankCounts.counts[index]}`} aria-pressed={rank === String(index)} onClick={() => setRank(rank === String(index) ? "" : String(index))}>
                {ROADMAP_TIER_NUMERALS[index]}<small>{rankCounts.counts[index]}</small>
              </button>)}
            </div>
            <div className="ti-tag-list">
              <button type="button" aria-pressed={rank === "none"} onClick={() => setRank(rank === "none" ? "" : "none")}>Не на карте<span>{rankCounts.none}</span></button>
            </div>
          </div>}
        </aside>

        <section className="ti-list" aria-label="Инструкции" aria-busy={loading}>
          {loading && <p className="rm-empty" role="status">Загружаем инструкции…</p>}
          {!loading && cards.length === 0 && !error && <p className="rm-empty">Инструкций пока нет. Нажмите «Добавить».</p>}
          {!loading && cards.length > 0 && visible.length === 0 && <p className="rm-empty">Ничего не найдено. Измените поиск или фильтр.</p>}
          {visible.length > 0 && <div className="ti-listbar">
            <button type="button" className="ti-link" onClick={pickAll}>{allPicked ? "Снять выделение" : "Выбрать все"}</button>
            <span>{visible.length === cards.length ? cards.length : `${visible.length} из ${cards.length}`}</span>
          </div>}
          <ul>
            {shown.map((card) => {
              const cover = catalogCoverUrl(card)
              const code = cardCode(card)
              const placed = placement.byInstruction.get(card.id)
              const isPicked = picked.has(card.id)
              const meta = [card.kit === "spike" ? "SPIKE" : "EV3", code ? `№ ${code}` : "", mapEditor ? (placed ? `${ROADMAP_TIER_NUMERALS[placed.rankIndex]} · ${rankNames[placed.rankIndex]}` : "не на карте") : ""].filter(Boolean)
              return <li key={card.id} className="ti-row" data-picked={isPicked || undefined}>
                <label className="ti-check"><input type="checkbox" checked={isPicked} onChange={() => togglePick(card.id)} aria-label={`Выбрать: ${card.title}`} /></label>
                <button type="button" className="ti-open" onClick={() => void openEditor(card.id)} disabled={openingId === card.id} aria-label={`Изменить: ${card.title}`}>
                  <span className="ti-cover">
                    <span className="ti-cover-art"><CoverArt seed={card.title} /></span>
                    {cover && <img src={cover} alt="" loading="lazy" onError={(event) => { event.currentTarget.style.display = "none" }} />}
                  </span>
                  <span className="ti-main">
                    <strong>{card.title}</strong>
                    <small>{openingId === card.id ? "Открываю…" : meta.join(" · ")}</small>
                    {card.topics.length > 0 && <span className="ti-tags-row">{card.topics.map((name) => <span key={name} className="ti-tag" style={{ "--h": topicHue(name) } as CSSProperties}>#{name}</span>)}</span>}
                  </span>
                </button>
              </li>
            })}
          </ul>
          {visible.length > shown.length && <button type="button" className="rm-btn-secondary ti-more" onClick={() => setLimit((n) => n + PAGE)}>Показать ещё</button>}
        </section>
      </div>

      {pickedIds.length > 0 && <BulkBar
        picked={pickedCards}
        busy={busy || placement.busy}
        popular={[...new Set([...TOPIC_PRESETS, ...suggestions.slice(0, 8)])]}
        onToggle={(name, remove) => changeTopics(pickedIds, remove ? [] : [name], remove ? [name] : [], remove ? `Тег «${name}» убран: ${pickedIds.length}.` : `Тег «${name}» добавлен: ${pickedIds.length}.`)}
        onClear={() => setPicked(new Set())}
        onRank={mapEditor ? async (index) => {
          // Уже стоящие на карте сохраняют награду, новые получают механику 1.
          let done = 0
          for (const card of pickedCards) {
            const was = placement.byInstruction.get(card.id)
            const reward = was ? { mechanics: was.mechanicsPoints, logic: was.logicPoints, creativity: was.creativityPoints } : DEFAULT_REWARD
            if (await placement.place(card.id, card.kit, index, reward)) done++; else break
          }
          if (done > 0) say(`На ранг «${rankNames[index]}» поставлено: ${done}.`)
        } : undefined}
      />}
    </div>

    {editor && <InstructionEditorDialog
      key={editor.data.id || "new"}
      data={editor.data}
      placement={editor.placement}
      suggestions={suggestions}
      onClose={() => setEditor(null)}
      onSaved={(created) => { setEditor(null); say(created ? "Инструкция опубликована." : "Изменения сохранены."); void load() }}
    />}
  </main>
}

/** Переименование и удаление выбранного тега во всём каталоге; новое имя, которое уже есть, сливает теги. Спрятано под одной строкой. */
function TopicManager({ name, count, busy, existing, onRename, onDelete }: {
  name: string; count: number; busy: boolean; existing: string[]; onRename: (next: string) => Promise<void>; onDelete: () => Promise<void>
}) {
  const [value, setValue] = useState(name)
  const next = cleanTopic(value)
  const merges = next !== "" && next !== name && existing.includes(next)
  return <details className="ti-topic-manager">
    <summary>Изменить тег «{name}»</summary>
    <form onSubmit={(event) => { event.preventDefault(); if (next && next !== name) void onRename(next) }}>
      <input value={value} maxLength={40} onChange={(event) => setValue(event.target.value)} aria-label="Новое название тега" />
      <button type="submit" className="rm-btn-secondary" disabled={busy || !next || next === name}>{merges ? "Слить" : "Переименовать"}</button>
    </form>
    <button type="button" className="ti-link ti-danger-link" disabled={busy}
      onClick={() => { if (window.confirm(`Убрать тег «${name}» у ${count} карточек? Сами инструкции останутся.`)) void onDelete() }}>Убрать тег у всех</button>
  </details>
}

/** Панель над выбранными: нажатие на тег добавляет его всем или, если он уже у всех, убирает; ранг выбирается списком. */
function BulkBar({ picked, busy, popular, onToggle, onClear, onRank }: {
  picked: CatalogCard[]; busy: boolean; popular: string[]
  onToggle: (name: string, remove: boolean) => Promise<boolean>; onClear: () => void; onRank?: (rankIndex: number) => Promise<void>
}) {
  const [draft, setDraft] = useState("")
  const options = [...new Set([...countTopics(picked).map((item) => item.name), ...popular])].slice(0, 16)
  const hasAll = (name: string) => picked.every((card) => card.topics.includes(name))
  const hasSome = (name: string) => picked.some((card) => card.topics.includes(name))
  async function addDraft() {
    const name = cleanTopic(draft)
    if (name && await onToggle(name, false)) setDraft("")
  }
  return <section className="ti-bulk" aria-label="Выбранные инструкции">
    <div className="ti-bulk-head">
      <strong>Выбрано: {picked.length}</strong>
      <button type="button" className="ti-link" onClick={onClear}><X size={14} aria-hidden="true" />Снять</button>
    </div>
    <div className="ti-chips">
      {options.map((name) => <button key={name} type="button" className="ti-chip" aria-pressed={hasAll(name) ? true : hasSome(name) ? "mixed" : false} disabled={busy} onClick={() => void onToggle(name, hasAll(name))}>{name}</button>)}
    </div>
    <div className="ti-bulk-row">
      <form onSubmit={(event) => { event.preventDefault(); void addDraft() }}>
        <input value={draft} maxLength={40} onChange={(event) => setDraft(event.target.value)} placeholder="Новый тег, Enter" aria-label="Новый тег" />
      </form>
      {onRank && <select aria-label="Поставить на ранг" value="" disabled={busy} onChange={(event) => { if (event.target.value !== "") void onRank(Number(event.target.value)) }}>
        <option value="">Поставить на ранг…</option>
        {rankNames.map((name, index) => <option key={name} value={index}>{ROADMAP_TIER_NUMERALS[index]} · {name}</option>)}
      </select>}
    </div>
  </section>
}
