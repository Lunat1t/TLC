import React from "react"
import { Hourglass, Trash2, Variable } from "lucide-react"
import type { WorkspaceBlock } from "@/lib/workspace"
import { BlockErrorBar } from "@/components/editor/controller-blocks"
import { ModuleBar } from "@/components/editor/module-bar"
import {
  DEFAULT_VARIABLE,
  DEFAULT_WAIT_SECONDS,
  MAX_VARIABLE_NAME,
  VARIABLE_OP_LABELS,
  VARIABLE_OPS,
  cleanVariableName,
  cleanVariableValue,
  cleanWaitSeconds,
} from "@/lib/block-registry"

type Change = (changes: Partial<WorkspaceBlock>) => void

const INPUT_CLASS = "h-[38px] rounded-md px-3 bg-white text-[#272423] font-bold text-[15px] shadow-xs"
export const TEXT_CLASS = "whitespace-nowrap text-[16px] font-bold tracking-tight"

/**
 * Поле с черновиком: пока ученик печатает («-», «0.» или стёр всё), блок не меняется.
 * Значение сохраняется по Enter или когда поле теряет фокус.
 */
function DraftInput({
  value,
  parse,
  onCommit,
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & {
  value: string
  parse: (text: string) => string
  onCommit: (text: string) => void
}) {
  const [draft, setDraft] = React.useState<string | null>(null)
  const commit = () => {
    if (draft === null) return
    const next = parse(draft)
    setDraft(null)
    if (next !== value) onCommit(next)
  }
  return (
    <input
      {...props}
      value={draft ?? value}
      onChange={e => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={e => { if (e.key === "Enter") commit() }}
    />
  )
}

export function NumberField({ value, label, clean, onCommit }: {
  value: number
  label: string
  clean: (raw: unknown, fallback: number) => number
  onCommit: (value: number) => void
}) {
  return (
    <DraftInput
      type="text"
      inputMode="decimal"
      aria-label={label}
      value={String(value)}
      parse={text => String(clean(text.replace(",", "."), value))}
      onCommit={text => onCommit(Number(text))}
      className={`${INPUT_CLASS} w-[78px] text-center`}
    />
  )
}

function NameField({ block, names, onChange }: { block: WorkspaceBlock; names: readonly string[]; onChange: Change }) {
  const listId = React.useId()
  const name = block.variable || DEFAULT_VARIABLE
  return (
    <>
      <DraftInput
        type="text"
        list={listId}
        maxLength={MAX_VARIABLE_NAME}
        aria-label="Имя переменной"
        title="Имя переменной"
        value={name}
        parse={cleanVariableName}
        onCommit={variable => onChange({ variable })}
        className={`${INPUT_CLASS} w-[110px]`}
      />
      <datalist id={listId}>
        {names.map(item => <option key={item} value={item} />)}
      </datalist>
    </>
  )
}

/** Текущее значение во время запуска программы. */
function LiveValue({ value }: { value: number | undefined }) {
  if (value === undefined) return null
  return (
    <span aria-label="Сейчас в переменной" className="whitespace-nowrap rounded-md bg-black/10 px-2 py-1 text-[13px] font-black tabular-nums">
      сейчас {value}
    </span>
  )
}

/** Блок «Ждать»: пауза перед следующим блоком. */
export function WaitBlock({ block, errorMessage, onChange }: { block: WorkspaceBlock; errorMessage?: string; onChange: Change }) {
  return (
    <div className="flex flex-col">
      <div className="flex flex-nowrap items-center min-h-[64px] px-3 py-2 gap-3">
        <span className={`inline-flex items-center gap-1.5 ${TEXT_CLASS}`}>
          <Hourglass size={16} aria-hidden="true" className="shrink-0" />
          <span>Ждать</span>
        </span>
        <NumberField
          label="Сколько секунд ждать"
          value={block.seconds ?? DEFAULT_WAIT_SECONDS}
          clean={cleanWaitSeconds}
          onCommit={seconds => onChange({ seconds })}
        />
        <span className={TEXT_CLASS}>сек</span>
      </div>
      <BlockErrorBar errorMessage={errorMessage} />
    </div>
  )
}

/** Блок «Переменная»: база задаёт число, модуль «Прибавить» меняет его на число. */
export function VariableSetBlock({ block, names, current, errorMessage, onChange }: {
  block: WorkspaceBlock
  names: readonly string[]
  current?: number
  errorMessage?: string
  onChange: Change
}) {
  const adds = Boolean(block.modules?.includes("change"))
  return (
    <div className="flex flex-col">
      <div className="flex flex-nowrap items-center min-h-[64px] px-3 py-2 gap-3">
        <span className={`inline-flex items-center gap-1.5 ${TEXT_CLASS}`}>
          <Variable size={16} aria-hidden="true" className="shrink-0" />
          <span>{adds ? "Изменить" : "Задать"}</span>
        </span>
        <NameField block={block} names={names} onChange={onChange} />
        <span className={TEXT_CLASS}>{adds ? "на" : "="}</span>
        <NumberField
          label={adds ? "Сколько прибавить" : "Новое значение"}
          value={block.amount ?? 0}
          clean={cleanVariableValue}
          onCommit={amount => onChange({ amount })}
        />
        <LiveValue value={current} />
        <ModuleBar blockType="var-set" block={block} subject="переменной" onChange={onChange} />
      </div>
      <BlockErrorBar errorMessage={errorMessage} />
    </div>
  )
}

/**
 * Сравнение переменной. В овале «Если» и «Пока» это условие,
 * а отдельным блоком в цепочке — «Ждать, пока …».
 */
export function VariableCheckBlock({ block, names, current, slotted = false, errorMessage, onChange, onStartDrag, onRemove }: {
  block: WorkspaceBlock
  names: readonly string[]
  current?: number
  slotted?: boolean
  errorMessage?: string
  onChange: Change
  onStartDrag?: (e: React.PointerEvent<HTMLDivElement>) => void
  onRemove?: () => void
}) {
  const op = block.compare || "gt"
  return (
    <div className="flex flex-col">
      <div
        data-block-cat={slotted ? "variables" : undefined}
        onPointerDown={e => {
          if (!onStartDrag || (e.target as HTMLElement).closest("button, select, input")) return
          onStartDrag(e)
        }}
        className={`flex flex-nowrap items-center gap-2 ${
          slotted
            ? "min-h-[48px] px-3 rounded-xl bg-[#f4ebda] cursor-grab active:cursor-grabbing pointer-events-auto"
            : "min-h-[64px] px-3 py-2"
        }`}
      >
        {!slotted && <span className={TEXT_CLASS}>Ждать, пока</span>}
        <NameField block={block} names={names} onChange={onChange} />
        <button
          type="button"
          aria-label={`Сравнение: ${VARIABLE_OP_LABELS[op]}. Нажмите, чтобы сменить`}
          title="Сменить сравнение"
          onClick={() => onChange({ compare: VARIABLE_OPS[(VARIABLE_OPS.indexOf(op) + 1) % VARIABLE_OPS.length] })}
          className={`${INPUT_CLASS} min-w-[38px] cursor-pointer`}
        >
          {VARIABLE_OP_LABELS[op]}
        </button>
        <NumberField
          label="С чем сравнить"
          value={block.amount ?? 0}
          clean={cleanVariableValue}
          onCommit={amount => onChange({ amount })}
        />
        <LiveValue value={current} />
        {slotted && onRemove && (
          <button type="button" aria-label="Убрать условие" title="Убрать условие" onClick={onRemove} className="grid size-[36px] shrink-0 place-items-center rounded-md bg-white">
            <Trash2 size={14} aria-hidden="true" />
          </button>
        )}
      </div>
      {!slotted && <BlockErrorBar errorMessage={errorMessage} />}
    </div>
  )
}
