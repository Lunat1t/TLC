"use client"

import { AlertTriangle, Settings2 } from "lucide-react"
import type { SessionState } from "@/lib/controller-runtime"

// Панель над доской редактора и строка состояния робота. Только разметка: действия приходят из
// src/app/editor/page.tsx.

export function BoardToolbar({
  inert, hasProject, chassisWarning, zoom, onChassis, onZoom,
}: {
  inert: boolean
  hasProject: boolean
  /** Есть блок «Шасси», а шасси проекта ещё не настроено. */
  chassisWarning: boolean
  zoom: number
  onChassis: () => void
  onZoom: (zoom: number) => void
}) {
  return (
    <div inert={inert || undefined} className="h-[54px] shrink-0 flex items-center gap-2 px-4 bg-white border-b border-[#1d1b1a73]">
      <button
        type="button"
        disabled={!hasProject}
        onClick={onChassis}
        aria-label="Настройки шасси"
        title="Настройки шасси"
        className={`min-h-[40px] h-[40px] px-3 rounded-[10px] border text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-40 ${
          chassisWarning
            ? "border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100"
            : "border-[#1d1b1a73] bg-white hover:bg-[#f9f4ec] text-[#3a3634]"
        }`}
      >
        <Settings2 size={15} aria-hidden="true" />
        <span>Шасси</span>
        {chassisWarning && (
          <AlertTriangle size={14} className="text-amber-600" aria-hidden="true" />
        )}
      </button>
      <span className="flex-1" />
      <button
        type="button"
        onClick={() => onZoom(zoom - 0.25)}
        aria-label="Уменьшить масштаб"
        className="grid place-items-center h-[34px] min-w-[34px] px-2 rounded-[9px] border border-[#1d1b1a73] bg-white hover:bg-[#f9f4ec] text-[#3a3634] font-bold"
      >
        −
      </button>
      <span className="min-w-[46px] text-center text-xs font-bold text-[#756e64]">
        {Math.round(zoom * 100)}%
      </span>
      <button
        type="button"
        onClick={() => onZoom(zoom + 0.25)}
        aria-label="Увеличить масштаб"
        className="grid place-items-center h-[34px] min-w-[34px] px-2 rounded-[9px] border border-[#1d1b1a73] bg-white hover:bg-[#f9f4ec] text-[#3a3634] font-bold"
      >
        +
      </button>
    </div>
  )
}

export function RobotStatusBar({
  robotState, startError, checking, starting, hub, bleAvailable, onReconnect, onConnect, onStop,
}: {
  robotState: SessionState
  startError: string
  checking: boolean
  starting: boolean
  hub: string | undefined
  bleAvailable: boolean
  onReconnect: () => void
  onConnect: () => void
  onStop: () => void
}) {
  if (!(checking || robotState.transport === "uploading" || robotState.transport === "starting-hub" || robotState.transport === "fault" || startError)) {
    return null
  }
  return (
    <div
      role={robotState.transport === "fault" ? "alert" : "status"}
      className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-1.5 text-xs font-semibold ${
        robotState.transport === "fault"
          ? "border-red-200 bg-red-50 text-red-900"
          : "border-[#1d1b1a73] bg-[#faf6ee] text-[#3a3634]"
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="truncate">{startError || robotState.message}</span>
        {robotState.transport === "uploading" && (
          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-[#f0e2cb]">
            <div
              className="h-full bg-[#555049] transition-all duration-150"
              style={{ width: `${Math.max(5, robotState.uploadProgress ?? 0)}%` }}
            />
          </div>
        )}
      </div>
      {robotState.transport === "fault" && (hub === "spike" || hub === "ev3") && (
        <div className="flex items-center gap-2 shrink-0">
          {robotState.needsManualHubProgram && (
            <a
              href="/hub_program.py"
              download="tlc_pybricks_controller.py"
              className="underline text-[#393533]"
            >
              Скачать вручную
            </a>
          )}
          {bleAvailable && (
            <button
              type="button"
              disabled={starting}
              onClick={onReconnect}
              className="rounded-full bg-[var(--bs-danger)] px-3 py-1 text-xs font-extrabold text-white hover:brightness-105 disabled:opacity-50"
            >
              Переподключить
            </button>
          )}
          {checking && (
            <button
              type="button"
              onClick={onStop}
              className="rounded-lg border border-red-300 bg-white px-2.5 py-1 text-xs font-bold text-red-900 hover:bg-red-100"
            >
              В редактор
            </button>
          )}
        </div>
      )}
      {checking && robotState.program === "trial-running" && robotState.transport !== "fault" && (hub === "spike" || hub === "ev3") && bleAvailable && (
        <button
          type="button"
          disabled={starting}
          onClick={onConnect}
          className="shrink-0 rounded-lg bg-[#555049] px-2.5 py-1 text-xs font-bold text-white hover:bg-[#34302f] disabled:opacity-50"
        >
          Подключить робота
        </button>
      )}
    </div>
  )
}
