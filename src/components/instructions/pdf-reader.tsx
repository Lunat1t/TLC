"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type TouchEvent } from "react"
import Link from "next/link"
import { createPortal } from "react-dom"
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist"
import {
  ArrowLeft,
  ArrowRight,
  Download,
  Maximize2,
  Minimize2,
  RefreshCw,
  ZoomOut,
} from "lucide-react"
import { useAccess } from "@/components/auth/access-provider"
import { markBuilt, reportActivity, type ClassRpcClient } from "@/lib/presence"
import { createClient } from "@/utils/supabase/client"
import { useWorkspaceSettings } from "@/components/lab/workspace-settings"
import type { Kit } from "@/lib/instructions/types"
import {
  PDFJS_WASM_URL,
  READER_ZOOM_OPTIONS,
  calculateReaderScale,
  calculateCanvasPixelRatio,
  clampPageNumber,
  deleteCachedPdfBytes,
  describeReaderError,
  loadStoredReaderState,
  normalizeReaderUserId,
  readCachedPdfBytes,
  saveStoredReaderState,
  selectPreloadPages,
  writeCachedPdfBytes,
  type PdfRotation,
  type ReaderZoom,
} from "@/lib/instructions/reader-storage"

interface PdfReaderProps {
  slug: string
  title: string
  /** Идентификатор инструкции: нужен, чтобы в уроке отправлять выбранного робота. */
  instructionId?: string
  kit?: Kit
  initialUserId?: string
}

interface GateBlockedState {
  status: number
  message: string
  href: string
  cta: string
}

interface PreRenderedEntry {
  key: string
  page: number
  canvas: HTMLCanvasElement
  cssWidth: number
  cssHeight: number
}

/** Двойное касание приближает до этого масштаба и возвращает обратно. */
const DOUBLE_TAP_ZOOM: ReaderZoom = 2
const DOUBLE_TAP_MS = 320
/** Страница всегда целиком: масштаб меняется двойным касанием или щипком. */
const FIT_MODE = "page" as const

export function PdfReader({ slug, title, instructionId, kit, initialUserId = "anon" }: PdfReaderProps) {
  const { userId: sessionUserId, ready: accessReady } = useAccess()
  const { settings } = useWorkspaceSettings()
  const effectiveUserId = normalizeReaderUserId(accessReady ? sessionUserId : initialUserId)
  const theme = settings.theme === "dark" ? "dark" : "light"

  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null)
  const [page, setPage] = useState(1)
  const [rotation, setRotation] = useState<PdfRotation>(0)
  const [zoom, setZoom] = useState<ReaderZoom>(1)
  const [stateReady, setStateReady] = useState(false)
  const [busy, setBusy] = useState(true)
  const [resumeFrom, setResumeFrom] = useState<number | null>(null)
  const [hudSlot, setHudSlot] = useState<HTMLElement | null>(null)
  useEffect(() => setHudSlot(document.getElementById("hud-slot")), [])
  const [loadProgress, setLoadProgress] = useState<number | null>(null)
  const [error, setError] = useState("")
  const [gateBlocked, setGateBlocked] = useState<GateBlockedState | null>(null)
  const [offlineCached, setOfflineCached] = useState(false)
  const [retryToken, setRetryToken] = useState(0)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [isPseudoFullscreen, setIsPseudoFullscreen] = useState(false)

  const readerRef = useRef<HTMLElement>(null)
  const areaRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const preRenderedRef = useRef<Map<string, PreRenderedEntry>>(new Map())
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null)
  const lastTapRef = useRef<{ x: number; y: number; time: number } | null>(null)
  const pinchRef = useRef<{ distance: number; ratio: number } | null>(null)
  const [size, setSize] = useState({ width: 640, height: 480 })
  const { width, height } = size

  const mapHref = "/ranks"
  const downloadHref = `/api/instructions/${encodeURIComponent(slug)}/download`

  useEffect(() => {
    const el = areaRef.current
    if (!el) return
    let frame = 0
    const updateWidth = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const style = getComputedStyle(el)
        const width = Math.max(1, el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight))
        const height = Math.max(1, el.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom))
        setSize((prev) => prev.width === width && prev.height === height ? prev : { width, height })
      })
    }
    updateWidth()
    const observer = new ResizeObserver(updateWidth)
    observer.observe(el)
    return () => { observer.disconnect(); cancelAnimationFrame(frame) }
  }, [])

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === readerRef.current)
    }
    document.addEventListener("fullscreenchange", onFullscreenChange)
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange)
  }, [])

  const toggleFullscreen = useCallback(() => {
    const node = readerRef.current
    if (!node) return
    if (document.fullscreenElement === node) {
      void document.exitFullscreen().catch(() => {
        setIsFullscreen(false)
        setIsPseudoFullscreen(false)
      })
      return
    }
    if (isPseudoFullscreen) {
      setIsPseudoFullscreen(false)
      return
    }
    if (typeof node.requestFullscreen === "function") {
      void node.requestFullscreen().catch(() => {
        setIsPseudoFullscreen(true)
      })
      return
    }
    setIsPseudoFullscreen(true)
  }, [isPseudoFullscreen])

  // Clear pre-rendered cache whenever layout/document parameters change.
  useEffect(() => {
    preRenderedRef.current.clear()
  }, [pdf, effectiveUserId, width, height, zoom, rotation])

  // Load document (with user-scoped IndexedDB cache + live gate re-check).
  useEffect(() => {
    let alive = true
    let task: ReturnType<typeof import("pdfjs-dist")["getDocument"]> | undefined

    preRenderedRef.current.clear()
    setPdf(null)
    setStateReady(false)
    setBusy(true)
    setError("")
    setGateBlocked(null)
    setOfflineCached(false)
    setLoadProgress(null)
    setResumeFrom(null)

    const saved = loadStoredReaderState(effectiveUserId, slug)
    setPage(saved.page)
    // Кнопки поворота больше нет: страница всегда стоит как в PDF, даже если раньше её повернули.
    setRotation(0)

    async function openFromNetwork(lib: typeof import("pdfjs-dist")): Promise<PDFDocumentProxy> {
      const loadingTask = lib.getDocument({
        url: `/api/instructions/${encodeURIComponent(slug)}/document`,
        // Каждый кусок — отдельный запрос с проверкой доступа на сервере, поэтому куски крупные.
        rangeChunkSize: 1048576,
        wasmUrl: PDFJS_WASM_URL,
      })
      task = loadingTask
      loadingTask.onProgress = (progressData: { loaded: number; total: number }) => {
        if (!alive) return
        if (progressData.total > 0) {
          setLoadProgress(Math.min(100, Math.round((progressData.loaded / progressData.total) * 100)))
        }
      }
      const doc = await loadingTask.promise
      // getData() докачивает весь файл; ждём, пока читалка покажет страницу, чтобы не мешать ей.
      setTimeout(() => {
        if (!alive) return
        void doc
          .getData()
          .then((bytes) => {
            if (alive) return writeCachedPdfBytes(effectiveUserId, slug, bytes)
          })
          .catch(() => {})
      }, 4000)
      return doc
    }

    async function verifyCacheAccess(): Promise<"allow" | "offline-allow" | "blocked" | "error"> {
      try {
        const res = await fetch(`/api/instructions/${encodeURIComponent(slug)}`, { cache: "no-store" })
        if (res.ok) return "allow"
        if (res.status === 401 || res.status === 403 || res.status === 404) {
          await deleteCachedPdfBytes(effectiveUserId, slug)
          let message =
            res.status === 401
              ? "Войдите в Brick Studio, чтобы открыть эту инструкцию."
              : "Нет доступа к этой инструкции."
          try {
            const body = (await res.json()) as { error?: { message?: string } }
            if (body?.error?.message) message = body.error.message
          } catch {}
          if (alive) {
            setGateBlocked({
              status: res.status,
              message,
              href:
                res.status === 401
                  ? `/login?next=${encodeURIComponent(`/instructions/${slug}/read`)}`
                  : mapHref,
              cta: res.status === 401 ? "Войти в аккаунт" : "Открыть ранги",
            })
            setBusy(false)
          }
          return "blocked"
        }
        return "error"
      } catch {
        if (effectiveUserId === normalizeReaderUserId(initialUserId)) {
          return "offline-allow"
        }
        return "error"
      }
    }

    void (async () => {
      try {
        const lib = await import("pdfjs-dist")
        if (!alive) return
        lib.GlobalWorkerOptions.workerSrc = "/vendor/pdf.worker.min.mjs"

        const cachedBytes = await readCachedPdfBytes(effectiveUserId, slug)
        if (!alive) return

        let doc: PDFDocumentProxy | null = null
        if (cachedBytes) {
          const verdict = await verifyCacheAccess()
          if (!alive || verdict === "blocked") return
          if (verdict === "allow" || verdict === "offline-allow") {
            try {
              const cacheTask = lib.getDocument({ data: cachedBytes, wasmUrl: PDFJS_WASM_URL })
              task = cacheTask
              doc = await cacheTask.promise
              if (alive && verdict === "offline-allow") setOfflineCached(true)
            } catch {
              await deleteCachedPdfBytes(effectiveUserId, slug)
              doc = null
            }
          } else {
            throw new Error("gate_unavailable")
          }
        }

        if (!doc) {
          doc = await openFromNetwork(lib)
        }
        if (!alive || !doc) return

        setPdf(doc)
        setPage((prev) => clampPageNumber(prev, doc.numPages))
        // Ученик вернулся к инструкции: подсказываем, откуда продолжаем, и даём начать сначала.
        if (saved.page > 1) setResumeFrom(clampPageNumber(saved.page, doc.numPages))
        setStateReady(true)
        setLoadProgress(100)
        setBusy(false)
      } catch (cause) {
        if (!alive) return
        setError(describeReaderError(cause, navigator.onLine))
        setBusy(false)
      }
    })()

    return () => {
      alive = false
      void task?.destroy()
    }
  }, [slug, effectiveUserId, initialUserId, mapHref, retryToken])

  // Подсказка «Продолжаем с шага» исчезает, как только ученик листает, или через несколько секунд.
  useEffect(() => {
    if (resumeFrom === null) return
    if (page !== resumeFrom) {
      setResumeFrom(null)
      return
    }
    const timer = window.setTimeout(() => setResumeFrom(null), 8000)
    return () => window.clearTimeout(timer)
  }, [page, resumeFrom])

  // Пока ученик собирает, экран планшета не гаснет.
  useEffect(() => {
    const wakeLock = (navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinel> } }).wakeLock
    if (!wakeLock) return
    let sentinel: WakeLockSentinel | null = null
    let active = true
    const acquire = () => {
      if (!active || document.visibilityState !== "visible" || sentinel) return
      wakeLock.request("screen").then((lock) => {
        if (!active) { void lock.release(); return }
        sentinel = lock
        lock.addEventListener("release", () => { if (sentinel === lock) sentinel = null })
      }, () => {})
    }
    acquire()
    document.addEventListener("visibilitychange", acquire)
    return () => {
      active = false
      document.removeEventListener("visibilitychange", acquire)
      void sentinel?.release().catch(() => {})
    }
  }, [])

  // Persist user-scoped page & rotation once the document is hydrated.
  useEffect(() => {
    if (!pdf || !stateReady) return
    saveStoredReaderState(effectiveUserId, slug, page, rotation)
  }, [pdf, stateReady, effectiveUserId, slug, page, rotation])

  // Render current page + pre-render +/-1 pages in offscreen canvases.
  useEffect(() => {
    if (!pdf) return
    const currentPdf = pdf
    let cancelled = false
    let activeRender: RenderTask | undefined
    const preloadRenders: RenderTask[] = []

    let preloadTimer: ReturnType<typeof setTimeout> | undefined
    const currentKey = `${page}:${width}:${height}:${FIT_MODE}:${zoom}:${rotation}`

    async function renderPageToCanvas(targetPage: number, targetCanvas: HTMLCanvasElement, trackActive: boolean) {
      const pdfPage = await currentPdf.getPage(targetPage)
      if (cancelled) return null
      const effectiveRotation = (pdfPage.rotate + rotation) % 360
      const baseView = pdfPage.getViewport({ scale: 1, rotation: effectiveRotation })
      const fitScale = calculateReaderScale(width, height, baseView.width, baseView.height, FIT_MODE)
      const viewport = pdfPage.getViewport({ scale: fitScale * zoom, rotation: effectiveRotation })

      const ratio = calculateCanvasPixelRatio(viewport.width, viewport.height, window.devicePixelRatio)
      targetCanvas.width = Math.max(1, Math.floor(viewport.width * ratio))
      targetCanvas.height = Math.max(1, Math.floor(viewport.height * ratio))
      targetCanvas.style.width = `${viewport.width}px`
      targetCanvas.style.height = `${viewport.height}px`

      const task = pdfPage.render({
        canvas: targetCanvas,
        viewport,
        transform: [ratio, 0, 0, ratio, 0, 0],
      })
      if (trackActive) activeRender = task
      else preloadRenders.push(task)

      await task.promise
      return { cssWidth: viewport.width, cssHeight: viewport.height }
    }

    async function preloadNeighbors() {
      const neighbors = selectPreloadPages(page, currentPdf.numPages)
      for (const neighbor of neighbors) {
        if (cancelled) return
        const key = `${neighbor}:${width}:${height}:${FIT_MODE}:${zoom}:${rotation}`
        if (preRenderedRef.current.has(key)) continue
        const offscreen = document.createElement("canvas")
        try {
          const size = await renderPageToCanvas(neighbor, offscreen, false)
          if (cancelled || !size) return
          preRenderedRef.current.set(key, {
            key,
            page: neighbor,
            canvas: offscreen,
            cssWidth: size.cssWidth,
            cssHeight: size.cssHeight,
          })
          for (const [entryKey, entry] of preRenderedRef.current) {
            if (Math.abs(entry.page - page) > 2 || preRenderedRef.current.size > 5) {
              if (entryKey !== key) preRenderedRef.current.delete(entryKey)
            }
          }
        } catch {
          // Ignore cancelled background pre-render errors.
        }
      }
    }

    function showCanvas(source: HTMLCanvasElement, cssWidth: number, cssHeight: number) {
      const target = canvasRef.current
      if (cancelled || !target) return
      target.width = source.width
      target.height = source.height
      target.style.width = `${cssWidth}px`
      target.style.height = `${cssHeight}px`
      target.getContext("2d")?.drawImage(source, 0, 0)
      areaRef.current?.scrollTo(0, 0)
    }

    function schedulePreload() {
      preloadTimer = setTimeout(() => { void preloadNeighbors() }, 250)
    }

    const cachedEntry = preRenderedRef.current.get(currentKey)
    if (cachedEntry && canvasRef.current) {
      showCanvas(cachedEntry.canvas, cachedEntry.cssWidth, cachedEntry.cssHeight)
      setError("")
      setBusy(false)
      schedulePreload()
    } else if (canvasRef.current) {
      setBusy(true)
      setError("")
      // Render into a private canvas so rapid resize/page changes cannot
      // race a cancelled PDF.js render using the same visible canvas.
      const offscreen = document.createElement("canvas")
      void renderPageToCanvas(page, offscreen, true)
        .then((size) => {
          if (cancelled || !size) return
          showCanvas(offscreen, size.cssWidth, size.cssHeight)
          setBusy(false)
          schedulePreload()
        })
        .catch(() => {
          if (cancelled) return
          setError("Не удалось показать страницу.")
          setBusy(false)
        })
    }

    return () => {
      cancelled = true
      clearTimeout(preloadTimer)
      activeRender?.cancel()
      for (const task of preloadRenders) {
        task.cancel()
      }
    }
  }, [pdf, page, width, height, zoom, rotation])

  // Keyboard navigation: Left/Right arrows + Escape for pseudo-fullscreen.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && isPseudoFullscreen) {
        event.preventDefault()
        setIsPseudoFullscreen(false)
        return
      }
      if (!pdf) return
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const target = event.target
      if (
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault()
        setPage((p) => Math.max(1, p - 1))
      } else if (event.key === "ArrowRight") {
        event.preventDefault()
        setPage((p) => Math.min(pdf.numPages, p + 1))
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [pdf, isPseudoFullscreen])

  const stepZoom = useCallback((direction: 1 | -1) => {
    setZoom((current) => {
      const index = READER_ZOOM_OPTIONS.indexOf(current)
      return READER_ZOOM_OPTIONS[Math.max(0, Math.min(READER_ZOOM_OPTIONS.length - 1, index + direction))]
    })
  }, [])

  const toggleZoom = useCallback(() => setZoom((current) => (current === 1 ? DOUBLE_TAP_ZOOM : 1)), [])

  const touchDistance = (event: TouchEvent<HTMLDivElement>) =>
    Math.hypot(event.touches[0].clientX - event.touches[1].clientX, event.touches[0].clientY - event.touches[1].clientY)

  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    if (event.touches.length === 2) {
      touchStartRef.current = null
      pinchRef.current = { distance: touchDistance(event), ratio: 1 }
      return
    }
    pinchRef.current = null
    const touch = event.touches[0]
    touchStartRef.current = touch ? { x: touch.clientX, y: touch.clientY, time: Date.now() } : null
  }

  function handleTouchMove(event: TouchEvent<HTMLDivElement>) {
    const pinch = pinchRef.current
    if (pinch && event.touches.length === 2 && pinch.distance > 0) pinch.ratio = touchDistance(event) / pinch.distance
  }

  function handleTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const pinch = pinchRef.current
    if (pinch) {
      if (event.touches.length > 0) return
      pinchRef.current = null
      if (pinch.ratio > 1.15) stepZoom(1)
      else if (pinch.ratio < 0.87) stepZoom(-1)
      return
    }
    const start = touchStartRef.current
    touchStartRef.current = null
    if (!start || !pdf || event.changedTouches.length !== 1) return
    const touch = event.changedTouches[0]
    const dx = touch.clientX - start.x
    const dy = touch.clientY - start.y
    const dt = Date.now() - start.time
    // Короткое касание на месте: два подряд меняют масштаб.
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && dt < 250) {
      const last = lastTapRef.current
      if (last && start.time - last.time < DOUBLE_TAP_MS && Math.hypot(start.x - last.x, start.y - last.y) < 40) {
        lastTapRef.current = null
        toggleZoom()
      } else {
        lastTapRef.current = { x: start.x, y: start.y, time: start.time }
      }
      return
    }
    // Листаем свайпом только при обычном масштабе: при увеличении жест двигает страницу.
    if (zoom !== 1 || Math.abs(dx) < 48 || Math.abs(dx) <= Math.abs(dy) * 1.4) return
    if (dx < 0) {
      setPage((p) => Math.min(pdf.numPages, p + 1))
    } else {
      setPage((p) => Math.max(1, p - 1))
    }
  }

  function handleDoubleClick(event: MouseEvent<HTMLDivElement>) {
    // На мышке двойной щелчок по странице делает то же, что двойное касание.
    if (pdf && event.target === canvasRef.current) toggleZoom()
  }

  const activeFullscreen = isFullscreen || isPseudoFullscreen
  const isFinalPage = Boolean(pdf && page >= pdf.numPages)
  const progressPct = pdf
    ? pdf.numPages > 1
      ? Math.round(((page - 1) / (pdf.numPages - 1)) * 100)
      : 100
    : 0

  // Ход сборки школьного ученика: выбранный робот и страница уходят преподавателю, пока ученик в аккаунте.
  // Пока база не приняла первый отчёт (не школьный ученик или миграции нет), «Собрал робота» не показывается.
  const { role: accessRole } = useAccess()
  const presenceClient = useMemo(() => createClient() as unknown as ClassRpcClient, [])
  const tracking = accessRole === "student" && Boolean(instructionId)
  const [presenceOk, setPresenceOk] = useState(false)
  const [builtMarked, setBuiltMarked] = useState(false)
  const [builtError, setBuiltError] = useState(false)
  const numPages = pdf?.numPages ?? 0
  useEffect(() => {
    setBuiltMarked(false)
  }, [instructionId])
  useEffect(() => {
    if (!tracking || !instructionId || numPages < 1) return
    // Небольшая задержка: быстрое листание не засыпает базу запросами.
    const timer = window.setTimeout(() => {
      reportActivity(presenceClient, instructionId, page, numPages).then(() => setPresenceOk(true), () => {})
    }, 1500)
    return () => window.clearTimeout(timer)
  }, [presenceClient, tracking, instructionId, page, numPages])

  async function handleBuilt() {
    setBuiltError(false)
    try {
      await markBuilt(presenceClient)
      setBuiltMarked(true)
    } catch {
      setBuiltError(true)
    }
  }

  // «Назад» и «Домой» уже есть в HUD: название и «во весь экран» встроены в него. В полном экране HUD скрыт, поэтому те же кнопки плавают поверх страницы.
  const tools = (
    <>
      <button
        type="button"
        className="instruction-chip pdf-tool-btn"
        onClick={toggleFullscreen}
        aria-pressed={activeFullscreen}
        aria-label={activeFullscreen ? "Выйти из полноэкранного режима" : "Во весь экран"}
        title={activeFullscreen ? "Выйти из полноэкранного режима" : "Во весь экран"}
      >
        {activeFullscreen ? <Minimize2 size={20} aria-hidden="true" /> : <Maximize2 size={20} aria-hidden="true" />}
      </button>
    </>
  )

  return (
    <main
      ref={readerRef}
      data-theme={theme}
      className={`pdf-reader${activeFullscreen ? " is-fullscreen" : ""}`}
    >
      {activeFullscreen
        ? <div className="pdf-float-tools">{tools}</div>
        : hudSlot && createPortal(<div className="instruction-toolbar instruction-hud-bar pdf-hud-bar"><strong title={title}>{title}</strong>{tools}</div>, hudSlot)}

      <div
        ref={areaRef}
        className={`pdf-paper-area${zoom > 1 ? " is-zoomed" : ""}`}
        aria-busy={busy}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onDoubleClick={handleDoubleClick}
      >
        {offlineCached && (
          <div className="pdf-status-pill" role="status">
            Без интернета: открыто из памяти устройства
          </div>
        )}

        {resumeFrom !== null && !error && (
          <div className="pdf-status-pill pdf-resume" role="status">
            <span>Продолжаем с шага {resumeFrom}</span>
            <button type="button" onClick={() => { setPage(1); setResumeFrom(null) }}>С начала</button>
          </div>
        )}

        {zoom > 1 && (
          <button type="button" className="pdf-zoom-reset" onClick={() => setZoom(1)} aria-label="Показать страницу целиком">
            <ZoomOut size={20} aria-hidden="true" />
            <span>Целиком</span>
          </button>
        )}

        {!pdf && busy && !error && !gateBlocked && (
          <div className="pdf-state-card" role="status">
            <p>
              {loadProgress !== null
                ? `Загрузка инструкции… ${loadProgress}%`
                : "Открытие инструкции…"}
            </p>
            <div className="pdf-progress-track" aria-hidden="true">
              <div
                className={`pdf-progress-fill${loadProgress === null ? " is-indeterminate" : ""}`}
                style={loadProgress !== null ? { width: `${loadProgress}%` } : undefined}
              />
            </div>
          </div>
        )}

        {gateBlocked && (
          <div className="pdf-state-card is-error" role="alert">
            <p>{gateBlocked.message}</p>
            <div className="pdf-state-actions">
              <Link className="pdf-cta-primary" href={gateBlocked.href}>
                {gateBlocked.cta}
              </Link>
            </div>
          </div>
        )}

        {error && !gateBlocked && (
          <div className="pdf-state-card is-error" role="alert">
            <p>{error}</p>
            <div className="pdf-state-actions">
              <button
                type="button"
                className="pdf-cta-primary"
                onClick={() => setRetryToken((token) => token + 1)}
              >
                <RefreshCw size={16} aria-hidden="true" />
                <span>Повторить</span>
              </button>
              <a className="pdf-cta-secondary" href={downloadHref}>
                <Download size={16} aria-hidden="true" />
                <span>Скачать PDF</span>
              </a>
            </div>
          </div>
        )}

        {pdf && busy && !error && (
          <div className="pdf-status-pill" role="status">
            Загрузка страницы…
          </div>
        )}

        <canvas
          ref={canvasRef}
          className="pdf-canvas"
          hidden={Boolean(gateBlocked || !pdf)}
          aria-label={`Страница ${page} из ${pdf?.numPages ?? "…"}: ${title}`}
        />
      </div>

      {isFinalPage && tracking && presenceOk && (
        <div className="pdf-finish-bar" role="region" aria-label="Сборка закончена">
          <span className="pdf-finish-text">
            {builtMarked ? "Учитель увидел. Подождите, он поставит очки." : builtError ? "Не получилось отметить. Нажмите ещё раз." : "Робот собран?"}
          </span>
          {!builtMarked && (
            <div className="pdf-finish-actions">
              <button type="button" className="pdf-cta-primary" onClick={() => void handleBuilt()}>
                Собрал робота
              </button>
            </div>
          )}
        </div>
      )}

      <footer className="pdf-footer">
        <button
          type="button"
          className="pdf-step-btn pdf-step-prev"
          disabled={!pdf || page <= 1}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          aria-label="Предыдущий шаг"
        >
          <ArrowLeft size={24} aria-hidden="true" />
          <span className="pdf-step-label">Назад</span>
        </button>

        <div className="pdf-step-info" aria-live="polite">
          <strong>{pdf ? `Шаг ${page} из ${pdf.numPages}` : "…"}</strong>
          <input
            type="range"
            className="pdf-bar"
            min={1}
            max={pdf ? pdf.numPages : 1}
            value={pdf ? page : 1}
            disabled={!pdf || pdf.numPages <= 1}
            onChange={(event) => setPage(Number(event.target.value))}
            style={{ "--pdf-progress": `${progressPct}%` } as CSSProperties}
            aria-label="Переход к шагу"
          />
        </div>

        <button
          type="button"
          className="pdf-step-btn pdf-step-next"
          disabled={!pdf || page >= pdf.numPages}
          onClick={() => setPage((p) => (pdf ? Math.min(pdf.numPages, p + 1) : p))}
          aria-label="Следующий шаг"
        >
          <span className="pdf-step-label">Дальше</span>
          <ArrowRight size={24} aria-hidden="true" />
        </button>
      </footer>
    </main>
  )
}
