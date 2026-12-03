"use client"

import * as React from "react"
import Link from "next/link"
import { RotateCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { HubPortsPanel } from "@/components/editor/hub-ports"
import { isMissingMotor, type HubPortsView } from "@/lib/hub-ports"
import type { DrivePort, DriveSettings } from "@/lib/controller-program"
import type { SessionState } from "@/lib/controller-runtime"

// Диалоги редактора. Здесь только разметка: состояние, сохранение и запуск остаются в
// src/app/editor/page.tsx и приходят через props.

export type BleSupport = { checked: boolean; available: boolean; reason: string }

export function RunPromptDialog({
  bleSupport, transport, pendingPybricksRun, onConnect, onTrial, onExport, onClose,
}: {
  bleSupport: BleSupport
  transport: SessionState["transport"]
  pendingPybricksRun: boolean
  onConnect: () => void
  onTrial: () => void
  onExport: () => void
  onClose: () => void
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Запуск программы"
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
      className="fixed inset-0 z-50 bg-[#201e1d]/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full max-w-[420px] rounded-t-md sm:rounded-md bg-white p-5 pb-6 sm:pb-5 shadow-2xl border border-[#1d1b1a73]">
        <h2 className="text-lg font-bold text-[#252221]">
          {bleSupport.checked && !bleSupport.available
            ? "Bluetooth недоступен в этом браузере"
            : transport === "fault"
              ? "Связь с роботом потеряна"
              : "Робот ещё не подключён"}
        </h2>
        <p className="mt-1.5 text-sm text-[#5f5951]">
          {bleSupport.checked && !bleSupport.available
            ? pendingPybricksRun
              ? `${bleSupport.reason} Вы можете скачать файл .py и запустить его в Pybricks Code.`
              : `${bleSupport.reason} Можно проверить управление в пробном режиме или открыть код Pybricks.`
            : transport === "fault"
              ? "Переподключите хаб по Bluetooth, и программа сразу запустится."
              : pendingPybricksRun
                ? "Подключите хаб по Bluetooth — код скомпилируется и сразу запустится на SPIKE Prime."
                : "IDE сама подготовит хаб по Bluetooth и сразу запустит ваше управление."}
        </p>
        <div className="mt-4 flex flex-col gap-2">
          {(!bleSupport.checked || bleSupport.available) && (
            <Button
              type="button"
              onClick={onConnect}
              className="min-h-[44px] w-full rounded-full bg-[var(--bs-action)] text-sm font-extrabold text-[var(--bs-on-action)] shadow-[0_4px_0_var(--bs-lip-action)] hover:brightness-105"
            >
              {transport === "fault" ? "Переподключить и запустить" : "Подключить и запустить"}
            </Button>
          )}
          {!pendingPybricksRun && (
            <Button
              type="button"
              variant={bleSupport.checked && !bleSupport.available ? "default" : "outline"}
              onClick={onTrial}
              className={`min-h-[44px] w-full rounded-md text-sm font-bold ${
                bleSupport.checked && !bleSupport.available
                  ? "bg-[#555049] hover:bg-[#34302f] text-white font-bold"
                  : "border-[#1d1b1a73] text-[#252221]"
              }`}
            >
              Пробный режим (без робота)
            </Button>
          )}
          {bleSupport.checked && !bleSupport.available && (
            <Button
              type="button"
              variant="outline"
              onClick={onExport}
              className="min-h-[44px] w-full rounded-md border-[#1d1b1a73] text-sm font-bold text-[#393533]"
            >
              {pendingPybricksRun ? "Скачать .py" : "Код Pybricks (.py)"}
            </Button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="mt-1 min-h-[40px] text-xs font-bold text-[#726b62] hover:text-[#252221]"
          >
            Отмена
          </button>
        </div>
      </div>
    </div>
  )
}

export function ChassisDialog({
  hub, robotState, motorPorts, portsView, draft, setDraft, onSave, onClose,
}: {
  hub: string
  robotState: SessionState
  motorPorts: readonly string[]
  portsView: HubPortsView
  draft: DriveSettings
  setDraft: React.Dispatch<React.SetStateAction<DriveSettings>>
  onSave: () => void
  onClose: () => void
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Настройки шасси"
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
      className="fixed inset-0 z-50 bg-[#201e1d]/50 grid place-items-center p-4"
    >
      <div className="w-full max-w-[380px] rounded-md border border-[#1d1b1a73] bg-white p-5 text-[#252221] shadow-2xl">
        <h2 className="text-lg font-bold mb-3">Настройки шасси</h2>
        {hub !== "ev3" && (
          <HubPortsPanel state={robotState} portList={motorPorts} className="mb-3" />
        )}
        <div className="flex flex-col gap-3">
          {([
            { label: "Левый мотор", portKey: "leftPort", revKey: "leftReversed" },
            { label: "Правый мотор", portKey: "rightPort", revKey: "rightReversed" },
          ] as const).map(({ label, portKey, revKey }) => (
            <div key={portKey} className="flex items-center justify-between gap-2 rounded-md border border-[#1d1b1a73] bg-[#fbf7f0] px-3 py-2">
              <span className="text-sm font-bold">
                {label}
                {isMissingMotor(portsView, draft[portKey]) && (
                  <span role="alert" className="block text-[11px] font-semibold text-red-700">
                    На порту {draft[portKey]} нет мотора
                  </span>
                )}
              </span>
              <div className="flex items-center gap-2">
                <select
                  aria-label={label}
                  value={draft[portKey]}
                  onChange={(e) => {
                    const port = e.target.value as DrivePort
                    const otherKey = portKey === "leftPort" ? "rightPort" : "leftPort"
                    setDraft((prev) => ({
                      ...prev,
                      [portKey]: port,
                      [otherKey]: prev[otherKey] === port ? prev[portKey] : prev[otherKey],
                    }))
                  }}
                  className="min-h-[36px] h-[36px] rounded-lg border border-[#1d1b1a73] bg-white px-2.5 text-sm font-bold"
                >
                  {motorPorts.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
                <button
                  type="button"
                  aria-label={`Инверсия: ${label.toLowerCase()}`}
                  aria-pressed={draft[revKey]}
                  title={draft[revKey] ? "Реверс (↺)" : "Прямо (↻)"}
                  onClick={() => setDraft((prev) => ({ ...prev, [revKey]: !prev[revKey] }))}
                  className={`min-h-[36px] min-w-[36px] h-[36px] px-2.5 rounded-lg border text-sm font-bold flex items-center gap-1 ${
                    draft[revKey]
                      ? "border-[#555049] bg-[#f6eee1] text-[#393533]"
                      : "border-[#1d1b1a73] bg-white text-[#3a3634]"
                  }`}
                >
                  <span>{draft[revKey] ? "↺" : "↻"}</span>
                </button>
              </div>
            </div>
          ))}
          <div className="flex items-center justify-between gap-2 rounded-md border border-[#1d1b1a73] bg-[#fbf7f0] px-3 py-2">
            <label htmlFor="chassis-speed-input" className="text-sm font-bold">Базовая скорость</label>
            <div className="flex items-center gap-1.5">
              <input
                id="chassis-speed-input"
                type="number"
                min="1"
                max="1000"
                value={draft.speed ?? 360}
                onChange={(e) => {
                  const val = Number(e.target.value)
                  if (!Number.isFinite(val)) return
                  setDraft((prev) => ({ ...prev, speed: Math.max(1, Math.min(1000, Math.round(val))) }))
                }}
                className="w-[80px] min-h-[36px] h-[36px] rounded-lg border border-[#1d1b1a73] bg-white px-2 text-center text-sm font-bold"
              />
              <span className="text-xs font-bold text-[#726b62]">°/с</span>
            </div>
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="outline" className="min-h-[40px]" onClick={onClose}>Отмена</Button>
          <Button
            type="button"
            className="min-h-[40px] bg-[#555049] hover:bg-[#34302f] text-white font-bold"
            onClick={onSave}
          >
            Сохранить
          </Button>
        </div>
      </div>
    </div>
  )
}

export function PanelErrorDialog({ message, onClose }: { message: string; onClose: () => void }) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Кнопка недоступна"
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
      className="fixed inset-0 z-50 bg-[#201e1d]/50 grid place-items-center p-4"
    >
      <div className="w-full max-w-sm rounded-md border border-[#b9b4ad] bg-white p-5 text-[#252221] shadow-xl">
        <h2 className="mb-3 text-lg font-bold">Кнопка недоступна</h2>
        <p className="whitespace-pre-line text-sm">{message}</p>
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-md bg-[#353230] px-4 py-2 font-bold text-white"
          >
            Понятно
          </button>
        </div>
      </div>
    </div>
  )
}

export function CodeDialog({ title, code, onDownload, onClose }: {
  title: string
  code: string
  onDownload: () => void
  onClose: () => void
}) {
  return <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 bg-[#201e1d]/50 grid place-items-center p-4"><div className="w-full max-w-[600px] rounded-md bg-white p-6 shadow-2xl"><h2 className="text-xl font-bold mb-3">{title}</h2><p className="text-sm mb-3">Загрузите файл в Pybricks Code и запустите на хабе.</p><textarea readOnly aria-label="Код программы Pybricks" value={code} className="w-full h-[210px] p-3 border rounded-lg font-mono text-sm"/><div className="flex justify-end gap-3 mt-4"><Button type="button" variant="outline" onClick={onDownload}>Скачать .py</Button><Button type="button" onClick={onClose}>Закрыть</Button></div></div></div>
}

export function LandscapeOverlay({
  manualHint, rotateButtonRef, onRotate,
}: {
  manualHint: boolean
  rotateButtonRef: React.RefObject<HTMLButtonElement | null>
  onRotate: () => void
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="editor-landscape-title"
      className="fixed inset-0 z-[13000] grid place-items-center bg-[#1e1c1b]/92 p-6 text-white-md"
    >
      <div className="w-full max-w-sm rounded-md border border-white/15 bg-[#262322] p-6 text-center shadow-2xl">
        <div className="mx-auto mb-4 grid size-14 place-items-center rounded-md bg-[#555049]/25 text-[#d12f20]">
          <RotateCw size={28} aria-hidden="true" />
        </div>
        <h2 id="editor-landscape-title" className="text-xl font-bold tracking-tight">
          Поверните экран горизонтально
        </h2>
        <p className="mt-2 text-sm text-[#ebd8b8]">
          Редактор работает только в альбомном режиме
        </p>
        {manualHint && (
          <p role="status" className="mt-3 rounded-md bg-white/10 px-3 py-2 text-xs font-semibold text-[#f6eee0]">
            Поверните устройство вручную
          </p>
        )}
        <div className="mt-5 flex flex-col gap-2.5">
          <button
            ref={rotateButtonRef}
            type="button"
            onClick={onRotate}
            className="min-h-[44px] w-full rounded-full bg-[var(--bs-action)] px-4 py-2.5 text-sm font-extrabold text-[var(--bs-on-action)] shadow-[0_4px_0_var(--bs-lip-action)] transition-[filter] hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--bs-text)]"
          >
            Перейти в горизонт
          </button>
          <Link
            href="/projects"
            className="grid min-h-[44px] w-full place-items-center rounded-md border border-white/20 px-4 py-2.5 text-sm font-bold text-[#f5ebdb] transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d12f20]"
          >
            На главную
          </Link>
        </div>
      </div>
    </div>
  )
}
