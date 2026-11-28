"use client"

import { useEffect, useMemo, useState } from "react"
import { ArrowDown, ArrowUp, ClipboardPaste, Copy, Save, Sparkles, Undo2, X } from "lucide-react"
import { suggestPlacements } from "@/lib/roadmap-suggest"
import { computeKitRoadmapState } from "@/lib/roadmap"
import {
  MAX_POINTS,
  changedRows,
  instructionCode,
  parsePlacementText,
  placementCards,
  placementOf,
  placementProblem,
  placementsFromCards,
  placementsToText,
  toBulkItems,
  type Placement,
  type TableRow,
} from "@/lib/roadmap-table"
import type { RoadmapCard, RoadmapKitId } from "@/lib/roadmap"
import type { RoadmapInstructionOption } from "@/lib/roadmap-client"
import { rankNames } from "@/lib/student-level"
import { createClient } from "@/utils/supabase/client"
import "./roadmap-table.css"

type SortKey = "code" | "pages" | "rank"
type RankFilter = "all" | "none" | number
type PointField = "mechanics" | "logic" | "creativity"

const CHUNK = 200
const POINT_COLUMNS: { field: PointField; label: string }[] = [
  { field: "mechanics", label: "Механика" },
  { field: "logic", label: "Логика" },
  { field: "creativity", label: "Творчество" },
]

interface RoadmapTableProps {
  kit: RoadmapKitId
  cards: RoadmapCard[]
  instructions: RoadmapInstructionOption[]
  onSaved: () => Promise<void> | void
  onMessage: (kind: "error" | "ok", text: string) => void
}

export function RoadmapTable({ kit, cards, instructions, onSaved, onMessage }: RoadmapTableProps) {
  const saved = useMemo(() => placementsFromCards(cards, kit), [cards, kit])
  const rows = useMemo<TableRow[]>(
    () =>
      instructions
        .filter((item) => item.kit === kit)
        .map((item) => ({
          id: item.id,
          slug: item.slug,
          title: item.title,
          code: instructionCode(item.title, item.slug),
          pages: item.pages,
        })),
    [instructions, kit],
  )

  const [draft, setDraft] = useState<Record<string, Placement>>(saved)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [search, setSearch] = useState("")
  const [rankFilter, setRankFilter] = useState<RankFilter>("all")
  const [onlyChanged, setOnlyChanged] = useState(false)
  const [sortKey, setSortKey] = useState<SortKey>("code")
  const [sortDesc, setSortDesc] = useState(false)
  const [bulkRank, setBulkRank] = useState("")
  const [pasteOpen, setPasteOpen] = useState(false)
  const [pasteText, setPasteText] = useState("")
  const [pasteNote, setPasteNote] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setDraft(saved)
    setSelected(new Set())
  }, [saved])

  const changed = useMemo(() => changedRows(rows, saved, draft), [rows, saved, draft])
  const changedIds = useMemo(() => new Set(changed.map((row) => row.id)), [changed])

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase()
    const list = rows.filter((row) => {
      const rank = placementOf(draft, row.id).rankIndex
      if (rankFilter === "none" && rank !== null) return false
      if (typeof rankFilter === "number" && rank !== rankFilter) return false
      if (onlyChanged && !changedIds.has(row.id)) return false
      if (!query) return true
      return row.title.toLowerCase().includes(query) || row.slug.toLowerCase().includes(query)
    })
    const direction = sortDesc ? -1 : 1
    const rankOf = (row: TableRow) => placementOf(draft, row.id).rankIndex ?? 99
    return list.sort((a, b) => {
      const diff = sortKey === "pages" ? (a.pages ?? 1e9) - (b.pages ?? 1e9) : sortKey === "rank" ? rankOf(a) - rankOf(b) : 0
      if (diff !== 0) return diff * direction
      return (a.code ?? a.slug).localeCompare(b.code ?? b.slug) * (sortKey === "code" ? direction : 1)
    })
  }, [rows, draft, rankFilter, onlyChanged, changedIds, search, sortKey, sortDesc])

  const tiers = useMemo(() => computeKitRoadmapState(kit, placementCards(rows, draft, kit)).tiers, [kit, rows, draft])
  const placedCount = rows.filter((row) => placementOf(draft, row.id).rankIndex !== null).length
  const lockedCount = rows.filter((row) => (placementOf(draft, row.id).rankIndex ?? 0) > 0).length
  const withoutPages = rows.filter((row) => row.pages === null).length
  const allVisibleSelected = visible.length > 0 && visible.every((row) => selected.has(row.id))

  function sortBy(key: SortKey) {
    if (sortKey === key) setSortDesc((value) => !value)
    else { setSortKey(key); setSortDesc(false) }
  }

  function update(id: string, patch: Partial<Placement>) {
    setDraft((prev) => ({ ...prev, [id]: { ...placementOf(prev, id), ...patch } }))
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleAllVisible() {
    setSelected((prev) => {
      const next = new Set(prev)
      for (const row of visible) {
        if (allVisibleSelected) next.delete(row.id)
        else next.add(row.id)
      }
      return next
    })
  }

  function applyBulkRank() {
    if (selected.size === 0 || bulkRank === "") return
    const rankIndex = bulkRank === "none" ? null : Number(bulkRank)
    setDraft((prev) => {
      const next = { ...prev }
      for (const id of selected) next[id] = { ...placementOf(prev, id), rankIndex }
      return next
    })
  }

  // Ранг и очки считаются по всем роботам набора, чтобы выбор строк не менял границы рангов.
  const suggestionTargets = selected.size > 0
    ? rows.filter((row) => selected.has(row.id))
    : rows.filter((row) => placementOf(draft, row.id).rankIndex === null)

  function applySuggestion() {
    const suggestions = new Map(suggestPlacements(rows.map((row) => ({ id: row.id, pages: row.pages }))).map((item) => [item.id, item]))
    const targets = suggestionTargets.filter((row) => suggestions.has(row.id))
    setDraft((prev) => {
      const next = { ...prev }
      for (const row of targets) {
        const item = suggestions.get(row.id)!
        next[row.id] = { rankIndex: item.rankIndex, mechanics: item.mechanicsPoints, logic: item.logicPoints, creativity: item.creativityPoints }
      }
      return next
    })
    const skipped = suggestionTargets.length - targets.length
    onMessage("ok", `Предложено по страницам: ${targets.length}. Проверьте и нажмите «Сохранить».${skipped > 0 ? ` Без числа страниц пропущено: ${skipped}.` : ""}`)
  }

  async function copyTable() {
    const text = placementsToText(rows, draft)
    try {
      await navigator.clipboard.writeText(text)
      onMessage("ok", "Таблица скопирована. Вставьте её в Excel, Google Таблицы или Notion.")
    } catch {
      setPasteText(text)
      setPasteNote("Скопируйте текст вручную.")
      setPasteOpen(true)
    }
  }

  function applyPaste() {
    const parsed = parsePlacementText(pasteText, rows, draft)
    if (parsed.applied > 0) setDraft((prev) => ({ ...prev, ...parsed.placements }))
    const problems = parsed.problems.length > 0 ? ` Не принято строк: ${parsed.problems.length}. ${parsed.problems.slice(0, 3).join(" ")}` : ""
    setPasteNote(`Принято строк: ${parsed.applied}.${problems}`)
    if (parsed.applied > 0 && parsed.problems.length === 0) {
      setPasteOpen(false)
      setPasteText("")
      onMessage("ok", `Из таблицы принято строк: ${parsed.applied}. Нажмите «Сохранить».`)
    }
  }

  async function save() {
    const invalid = changed.find((row) => placementProblem(placementOf(draft, row.id)))
    if (invalid) {
      onMessage("error", `${invalid.code ? `№ ${invalid.code}` : invalid.slug}: ${placementProblem(placementOf(draft, invalid.id))}`)
      return
    }
    setSaving(true)
    try {
      const items = toBulkItems(changed, draft)
      let savedCount = 0
      let removed = 0
      let skipped = 0
      for (let start = 0; start < items.length; start += CHUNK) {
        const { data, error } = await createClient().rpc("tlc_roadmap_bulk_set", { p_kit: kit, p_items: items.slice(start, start + CHUNK) })
        if (error) throw error
        const result = (data ?? {}) as { saved?: number; removed?: number; skipped_with_progress?: number }
        savedCount += result.saved ?? 0
        removed += result.removed ?? 0
        skipped += result.skipped_with_progress ?? 0
      }
      onMessage("ok", `Сохранено: ${savedCount}. Убрано с карты: ${removed}.${skipped > 0 ? ` Не убрано из-за зачётов учеников: ${skipped}.` : ""}`)
      await onSaved()
    } catch (error) {
      onMessage("error", error instanceof Error && error.message ? `Не удалось сохранить: ${error.message}` : "Не удалось сохранить таблицу.")
    } finally {
      setSaving(false)
    }
  }

  function sortIcon(key: SortKey) {
    if (sortKey !== key) return null
    return sortDesc ? <ArrowDown size={14} aria-hidden="true" /> : <ArrowUp size={14} aria-hidden="true" />
  }

  if (rows.length === 0) {
    return <div className="rm-empty" style={{ marginTop: 20 }}>Для этого набора пока нет опубликованных инструкций.</div>
  }

  return (
    <section className="rt-wrap" aria-label="Таблица роботов">
      <ol className="rt-ranks" aria-label="Роботов на каждом ранге">
        {tiers.map((tier) => (
          <li key={tier.rankIndex}>
            <button
              type="button"
              className={tier.cards.length === 0 ? "is-empty" : undefined}
              aria-pressed={rankFilter === tier.rankIndex}
              onClick={() => setRankFilter(rankFilter === tier.rankIndex ? "all" : tier.rankIndex)}
            >
              <strong>{tier.rankName}</strong>
              <span>{tier.cards.length} роб. · {tier.tierTotal} очк.</span>
              <small>{tier.rankIndex === 0 ? "старт" : tier.tierConfigured ? `открыт с ${tier.threshold} очк.` : "недоступен"}</small>
              {tier.rankIndex < rankNames.length - 1 && tier.cards.length > 0 && (
                <small>до следующего ~{Math.max(1, Math.ceil(tier.stepCost / (tier.tierTotal / tier.cards.length)))} роб.</small>
              )}
            </button>
          </li>
        ))}
        <li>
          <button type="button" aria-pressed={rankFilter === "none"} onClick={() => setRankFilter(rankFilter === "none" ? "all" : "none")}>
            <strong>Без ранга</strong>
            <span>{rows.length - placedCount} роб.</span>
            <small>открыты всем</small>
          </button>
        </li>
      </ol>

      <div className="rt-toolbar">
        <label className="rt-field">
          <span>Поиск</span>
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Номер или название" />
        </label>
        <label className="rt-field">
          <span>Ранг</span>
          <select value={String(rankFilter)} onChange={(event) => {
            const value = event.target.value
            setRankFilter(value === "all" || value === "none" ? value : Number(value))
          }}>
            <option value="all">Все</option>
            <option value="none">Без ранга</option>
            {rankNames.map((name, index) => <option key={name} value={index}>{name}</option>)}
          </select>
        </label>
        <label className="rt-check">
          <input type="checkbox" checked={onlyChanged} onChange={(event) => setOnlyChanged(event.target.checked)} />
          <span>Только изменённые</span>
        </label>
        <p className="rt-stats" role="status">
          Показано {visible.length} из {rows.length} · на карте {placedCount} · без ранга {rows.length - placedCount} · изменено {changed.length}
        </p>
      </div>

      <div className="rt-toolbar">
        <label className="rt-field">
          <span>Выбрано: {selected.size}</span>
          <select value={bulkRank} onChange={(event) => setBulkRank(event.target.value)} aria-label="Ранг для выбранных">
            <option value="">Ранг для выбранных…</option>
            <option value="none">Без ранга</option>
            {rankNames.map((name, index) => <option key={name} value={index}>{name}</option>)}
          </select>
        </label>
        <button type="button" className="rm-btn-secondary" disabled={selected.size === 0 || bulkRank === ""} onClick={applyBulkRank}>
          Применить
        </button>
        <button type="button" className="rm-btn-secondary" disabled={suggestionTargets.length === 0} onClick={applySuggestion}
          title="Ранг и очки по числу страниц инструкции">
          <Sparkles size={16} aria-hidden="true" />
          Предложить по страницам ({suggestionTargets.length})
        </button>
        <button type="button" className="rm-btn-secondary" onClick={() => void copyTable()}>
          <Copy size={16} aria-hidden="true" />
          Скопировать
        </button>
        <button type="button" className="rm-btn-secondary" onClick={() => { setPasteNote(""); setPasteOpen((open) => !open) }} aria-expanded={pasteOpen}>
          <ClipboardPaste size={16} aria-hidden="true" />
          Вставить
        </button>
        <button type="button" className="rm-btn-secondary" disabled={changed.length === 0 || saving} onClick={() => { setDraft(saved); setSelected(new Set()) }}>
          <Undo2 size={16} aria-hidden="true" />
          Отменить правки
        </button>
        <button type="button" className="rm-btn-primary" disabled={changed.length === 0 || saving} onClick={() => void save()}>
          <Save size={16} aria-hidden="true" />
          {saving ? "Сохраняем…" : `Сохранить (${changed.length})`}
        </button>
      </div>

      {pasteOpen && (
        <div className="rt-paste">
          <div className="rt-paste-head">
            <strong>Вставка из таблицы</strong>
            <button type="button" className="rt-icon-btn" onClick={() => setPasteOpen(false)} aria-label="Закрыть">
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <p>Колонки: Номер, Ранг, Механика, Логика, Творчество. Заголовок можно не вставлять. Ранг — название, число 1–8 или пусто.</p>
          <textarea value={pasteText} onChange={(event) => setPasteText(event.target.value)} rows={6} aria-label="Текст таблицы" />
          <div className="rt-paste-actions">
            <button type="button" className="rm-btn-primary" disabled={pasteText.trim() === ""} onClick={applyPaste}>Принять</button>
            {pasteNote && <span role="status">{pasteNote}</span>}
          </div>
        </div>
      )}

      <p className="rt-note">
        Ранг выше «{rankNames[0]}» закрывает робота для учеников, пока они не достигнут этого ранга. Сейчас закрыто: {lockedCount}.
        {withoutPages > 0 ? ` Без числа страниц: ${withoutPages}.` : ""}
      </p>

      <div className="rt-scroll">
        <table className="rt-table">
          <thead>
            <tr>
              <th className="rt-col-check">
                <input type="checkbox" checked={allVisibleSelected} onChange={toggleAllVisible} aria-label="Выбрать все показанные" />
              </th>
              <th><button type="button" onClick={() => sortBy("code")}>№ {sortIcon("code")}</button></th>
              <th>Название</th>
              <th><button type="button" onClick={() => sortBy("pages")}>Страниц {sortIcon("pages")}</button></th>
              <th><button type="button" onClick={() => sortBy("rank")}>Ранг {sortIcon("rank")}</button></th>
              {POINT_COLUMNS.map((column) => <th key={column.field}>{column.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => {
              const placement = placementOf(draft, row.id)
              const label = row.code ? `№ ${row.code}` : row.slug
              const onMap = placement.rankIndex !== null
              const problem = placementProblem(placement)
              return (
                <tr key={row.id} className={changedIds.has(row.id) ? "is-changed" : undefined} data-problem={problem ? "true" : undefined}>
                  <td className="rt-col-check">
                    <input type="checkbox" checked={selected.has(row.id)} onChange={() => toggle(row.id)} aria-label={`Выбрать ${label}`} />
                  </td>
                  <td className="rt-code">{row.code ?? "—"}</td>
                  <td className="rt-title" title={row.title}>{row.title}</td>
                  <td className="rt-num">{row.pages ?? "—"}</td>
                  <td>
                    <select
                      value={placement.rankIndex === null ? "" : String(placement.rankIndex)}
                      onChange={(event) => update(row.id, { rankIndex: event.target.value === "" ? null : Number(event.target.value) })}
                      aria-label={`Ранг ${label}`}
                    >
                      <option value="">—</option>
                      {rankNames.map((name, index) => <option key={name} value={index}>{name}</option>)}
                    </select>
                  </td>
                  {POINT_COLUMNS.map((column) => (
                    <td key={column.field}>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={MAX_POINTS}
                        disabled={!onMap}
                        value={onMap ? placement[column.field] : ""}
                        onChange={(event) => update(row.id, { [column.field]: Math.max(0, Math.min(MAX_POINTS, Math.trunc(Number(event.target.value) || 0))) })}
                        aria-label={`${column.label} ${label}`}
                      />
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
        {visible.length === 0 && <div className="rm-empty">Ничего не найдено.</div>}
      </div>
    </section>
  )
}
