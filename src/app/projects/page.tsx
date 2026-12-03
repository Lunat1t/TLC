"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowDownUp, Clock3, Download, MoreHorizontal, Pencil, Plus, Search, Trash2, Upload, X } from "lucide-react"
import "../home.css"
import "./projects.css"
import { useAccountProjects } from "@/components/lab/account-projects"
import { HubIllustration } from "@/components/lab/hub-illustrations"
import { InstallAppButton } from "@/components/projects/install-app-button"
import {
  HUBS,
  importProject,
  makeProject,
  projectName,
  type HubType,
  type RobotProject,
} from "@/lib/projects"
import { countLabel, filterProjects, nextProjectName, type HubFilter, type ProjectSort } from "@/lib/project-list"
import { playUiSound } from "@/lib/ui-sound"

function createId() {
  return globalThis.crypto?.randomUUID?.() || `project-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.valueOf()) ? "" : new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" }).format(date)
}

export default function ProjectsPage() {
  const router = useRouter()
  const library = useAccountProjects()
  const projects = library.projects
  const rawRef = React.useRef<string | null>(null)
  React.useEffect(() => { rawRef.current = library.raw }, [library.raw])

  const [query, setQuery] = React.useState("")
  const [hub, setHub] = React.useState<HubFilter>("all")
  const [sort, setSort] = React.useState<ProjectSort>("updated")
  const [notice, setNotice] = React.useState<{ text: string; error: boolean } | null>(null)
  const [menuId, setMenuId] = React.useState<string | null>(null)
  const [renameId, setRenameId] = React.useState<string | null>(null)
  const [renameValue, setRenameValue] = React.useState("")
  const [pickerOpen, setPickerOpen] = React.useState(false)
  const [newName, setNewName] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const pickerRef = React.useRef<HTMLDialogElement>(null)
  const renameRef = React.useRef<HTMLDialogElement>(null)
  const fileRef = React.useRef<HTMLInputElement>(null)

  React.useEffect(() => { if (pickerOpen) pickerRef.current?.showModal(); else pickerRef.current?.close() }, [pickerOpen])
  React.useEffect(() => { if (renameId) renameRef.current?.showModal(); else renameRef.current?.close() }, [renameId])
  React.useEffect(() => {
    if (!menuId) return
    const close = () => setMenuId(null)
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") close() }
    window.addEventListener("pointerdown", close)
    window.addEventListener("keydown", escape)
    return () => { window.removeEventListener("pointerdown", close); window.removeEventListener("keydown", escape) }
  }, [menuId])

  const draftsRef = React.useRef<HTMLDetailsElement | null>(null)
  const shouldExpandDrafts = Boolean(library.userId && library.drafts.length > 0)
  React.useEffect(() => {
    if (!shouldExpandDrafts) return
    const syncDraftsHash = () => {
      const recover = new URLSearchParams(window.location.search).get("recover") === "1"
      if (window.location.hash === "#drafts" || recover) {
        if (draftsRef.current) {
          draftsRef.current.open = true
          draftsRef.current.scrollIntoView({ block: "nearest" })
        }
      }
    }
    syncDraftsHash()
    window.addEventListener("hashchange", syncDraftsHash)
    window.addEventListener("popstate", syncDraftsHash)
    return () => {
      window.removeEventListener("hashchange", syncDraftsHash)
      window.removeEventListener("popstate", syncDraftsHash)
    }
  }, [shouldExpandDrafts])
  function downloadBackup(raw: string | null, filename = "tlc-browser-programs-backup.json") {
    if (raw === null) return
    const url = URL.createObjectURL(new Blob([raw], { type: "application/json" }))
    const link = document.createElement("a")
    link.href = url
    link.download = filename
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  // Programs made on this device before signing in move into the account without asking.
  const autoImportStartedRef = React.useRef<string | null>(null)
  React.useEffect(() => {
    if (!library.ready || !library.userId || library.localCount === 0) return
    if (autoImportStartedRef.current === library.userId) return
    autoImportStartedRef.current = library.userId
    void library.copyLocalPrograms({ clearLocal: true }).catch((error) => {
      setNotice({ text: error instanceof Error ? error.message : "Не удалось перенести локальные программы.", error: true })
    })
  }, [library.ready, library.userId, library.localCount, library.copyLocalPrograms])

  const shown = React.useMemo(() => filterProjects(projects, { query, hub, sort }), [projects, query, hub, sort])

  async function commit(next: RobotProject[]) {
    rawRef.current = await library.save(next, rawRef.current)
  }
  function fail(error: unknown, fallback: string) {
    setNotice({ text: error instanceof Error ? error.message : fallback, error: true })
  }

  function openPicker() {
    setNewName(nextProjectName(projects))
    playUiSound("open")
    setPickerOpen(true)
  }

  async function create(type: HubType) {
    if (busy) return
    if (!library.ready) { setNotice({ text: library.error || "Дождитесь загрузки программ.", error: true }); return }
    setBusy(true)
    try {
      const created = makeProject(newName.trim().slice(0, 64) || nextProjectName(projects), type, createId())
      await commit([...projects, created])
      playUiSound("stamp")
      setPickerOpen(false)
      router.push(`/editor?id=${encodeURIComponent(created.id)}`)
    } catch (error) { fail(error, "Не удалось сохранить проект.") } finally { setBusy(false) }
  }

  async function rename(e: React.FormEvent) {
    e.preventDefault()
    const target = projects.find(p => p.id === renameId)
    if (!target) return
    try {
      const name = projectName(renameValue)
      await commit(projects.map(p => p.id === target.id ? { ...p, name, updatedAt: new Date().toISOString() } : p))
      setRenameId(null)
      setNotice({ text: "Название проекта сохранено.", error: false })
    } catch (error) { fail(error, "Не удалось переименовать проект.") }
  }

  async function remove(project: RobotProject) {
    if (!window.confirm(`Удалить проект «${project.name}»?`)) return
    try {
      await commit(projects.filter(p => p.id !== project.id))
      setNotice({ text: "Проект удалён.", error: false })
    } catch (error) { fail(error, "Не удалось удалить проект.") }
  }

  function exportProject(project: RobotProject) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(project, null, 2)], { type: "application/json" }))
    const link = document.createElement("a")
    link.href = url
    link.download = `${project.name.replace(/[\\/:*?"<>|]/g, "-")}.robotproj.json`
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function importFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    try {
      if (file.size > 1_000_000) throw new Error("Файл проекта слишком большой.")
      const imported = importProject(await file.text(), createId())
      await commit([...projects, imported])
      setNotice({ text: `Проект «${imported.name}» открыт и сохранён.`, error: false })
    } catch (error) { fail(error, "Не удалось открыть файл.") }
  }

  return (
    <div className="home-shell">
      <div className="home-content">
        <main className="home-main projects-main">
          <header className="projects-head">
            <div>
              <h1>Проекты</h1>
              <p>{countLabel(projects.length)}{shown.length !== projects.length ? ` · найдено ${shown.length}` : ""}</p>
            </div>
            <div className="projects-actions">
              <button type="button" className="home-new-button" onClick={openPicker}><Plus size={19} aria-hidden="true" /> Новый</button>
              <InstallAppButton />
              <button type="button" className="home-import projects-icon-button" onClick={() => fileRef.current?.click()} aria-label="Открыть файл" title="Открыть файл"><Upload size={18} aria-hidden="true" /></button>
              <input ref={fileRef} type="file" accept=".json,.robotproj.json,application/json" onChange={importFile} hidden />
            </div>
          </header>

          {library.error && !library.ready && <p role="alert" className="home-notice home-notice-error">{library.error}</p>}
          {library.userId && library.drafts.length > 0 && <details id="drafts" ref={draftsRef} className="mb-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm">
            <summary>Несохранённые программы на этом устройстве ({library.drafts.length})</summary>
            <p className="my-2">Можно восстановить правки в аккаунте или скачать отдельную копию. При конфликте с другим устройством копия сохранится здесь.</p>
            {library.drafts.map(draft => {
              const program = draft.projects.find(item => item.id === draft.projectId)
              return <div key={draft.key} className="flex flex-wrap items-center gap-3 py-1">
                <strong>{program?.name || "Программа"}</strong>
                <time dateTime={draft.savedAt}>{new Date(draft.savedAt).toLocaleString("ru-RU")}</time>
                <button type="button" className="home-import" disabled={!library.ready || library.saving} onClick={async () => {
                  if (!window.confirm("Восстановить эту копию программы в текущем аккаунте? Изменения с другого устройства будут проверены перед сохранением.")) return
                  try { await library.restoreDraft(draft); setNotice({ text: "Копия восстановлена в аккаунте.", error: false }) }
                  catch (error) { setNotice({ text: error instanceof Error ? error.message : "Не удалось восстановить копию.", error: true }) }
                }}>Восстановить</button>
                <button type="button" className="home-import" onClick={() => downloadBackup(JSON.stringify(program || draft.projects), "tlc-recovered-program.robotproj.json")}>Скачать копию</button>
              </div>
            })}
          </details>}
          {notice && <p role="status" className={`home-notice ${notice.error ? "home-notice-error" : "home-notice-success"}`}>{notice.text}</p>}

          <div className="projects-tools">
            <label className="projects-search">
              <Search size={17} aria-hidden="true" />
              <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Найти проект" aria-label="Найти проект" maxLength={64} />
            </label>
            <div className="projects-chips" role="group" aria-label="Тип робота">
              {([["all", "Все"], ["spike", HUBS.spike], ["ev3", HUBS.ev3]] as const).map(([value, label]) => (
                <button key={value} type="button" className="projects-chip" aria-pressed={hub === value} onClick={() => { playUiSound("tap"); setHub(value) }}>{label}</button>
              ))}
            </div>
            <label className="projects-sort">
              <ArrowDownUp size={16} aria-hidden="true" />
              <select aria-label="Сортировка" value={sort} onChange={e => setSort(e.target.value as ProjectSort)}>
                <option value="updated">Недавно изменённые</option>
                <option value="created">Новые сверху</option>
                <option value="name">По названию</option>
              </select>
            </label>
          </div>

          <ul className="projects-grid" aria-label="Список проектов">
            {!library.ready && projects.length === 0 ? (
              <li className="home-empty">Загружаем проекты…</li>
            ) : projects.length === 0 ? (
              <li className="projects-empty"><button type="button" onClick={openPicker}><span aria-hidden="true"><Plus size={28} /></span>Первый проект</button></li>
            ) : shown.length === 0 ? (
              <li className="home-empty">Ничего не найдено. Измените запрос или фильтр.</li>
            ) : shown.map((project, index) => (
              <li key={project.id} className="projects-card" style={{ "--i": Math.min(index, 8) } as React.CSSProperties}>
                <Link prefetch={false} href={`/editor?id=${encodeURIComponent(project.id)}`} className="projects-card-link" title={`Открыть проект ${project.name}`} onClick={() => playUiSound("tap")}>
                  <span className={`projects-card-strip is-${project.hub}`}>{HUBS[project.hub]}</span>
                  <span className="projects-card-body">
                    <span className="projects-card-photo" aria-hidden="true"><HubIllustration hub={project.hub} /></span>
                    <span className="projects-card-copy">
                      <strong>{project.name}</strong>
                      <small><Clock3 size={13} aria-hidden="true" /> {formatDate(project.updatedAt)}</small>
                    </span>
                  </span>
                </Link>
                <div className="projects-card-menu" onPointerDown={e => e.stopPropagation()}>
                  <button type="button" className="home-project-menu" aria-label={`Переименовать проект ${project.name}`} title="Переименовать" onClick={() => { setMenuId(null); setRenameValue(project.name); setRenameId(project.id) }}><Pencil size={16} aria-hidden="true" /></button>
                  <button type="button" className="home-project-menu" aria-haspopup="menu" aria-expanded={menuId === project.id} aria-label={`Действия с проектом ${project.name}`} onClick={() => setMenuId(menuId === project.id ? null : project.id)}><MoreHorizontal size={18} aria-hidden="true" /></button>
                  {menuId === project.id && (
                    <div className="projects-menu" role="menu">
                      <button role="menuitem" type="button" onClick={() => { setMenuId(null); exportProject(project) }}><Download size={15} aria-hidden="true" /> Скачать файл</button>
                      <button role="menuitem" type="button" className="is-danger" onClick={() => { setMenuId(null); void remove(project) }}><Trash2 size={15} aria-hidden="true" /> Удалить</button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </main>
      </div>

      <dialog ref={pickerRef} className="program-picker" aria-labelledby="projects-picker-title" onCancel={e => { if (busy) e.preventDefault(); else setPickerOpen(false) }} onClose={() => setPickerOpen(false)}>
        <div className="program-picker-head">
          <h2 id="projects-picker-title">Выберите робота</h2>
          <button type="button" className="program-picker-close" disabled={busy} onClick={() => setPickerOpen(false)} aria-label="Закрыть выбор робота"><X size={20} aria-hidden="true" /></button>
        </div>
        <input
          className="projects-name-input"
          value={newName}
          onChange={e => setNewName(e.target.value)}
          maxLength={64}
          disabled={busy}
          aria-label="Название проекта"
        />
        <div className="program-picker-grid">
          {(["ev3", "spike"] as const).map(type => (
            <button type="button" key={type} autoFocus={type === "ev3"} disabled={busy} className="program-picker-card" onClick={() => void create(type)}>
              <span className="program-picker-stage" aria-hidden="true"><HubIllustration hub={type} /></span>
              <span className="program-picker-label">{HUBS[type]}</span>
            </button>
          ))}
        </div>
      </dialog>

      <dialog ref={renameRef} className="program-picker" aria-labelledby="projects-rename-title" onCancel={() => setRenameId(null)} onClose={() => setRenameId(null)}>
        <form onSubmit={rename} className="projects-rename">
          <h2 id="projects-rename-title">Название проекта</h2>
          <input autoFocus required maxLength={64} value={renameValue} onChange={e => setRenameValue(e.target.value)} aria-label="Название проекта" />
          <div className="program-picker-footer">
            <button type="button" className="program-picker-cancel" onClick={() => setRenameId(null)}>Отмена</button>
            <button type="submit" className="home-new-button">Сохранить</button>
          </div>
        </form>
      </dialog>
    </div>
  )
}
