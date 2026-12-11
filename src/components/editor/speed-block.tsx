import { Gauge } from "lucide-react"
import type { WorkspaceBlock } from "@/lib/workspace"
import { BlockErrorBar } from "@/components/editor/controller-blocks"
import { ModuleBar } from "@/components/editor/module-bar"
import { NumberField, TEXT_CLASS } from "@/components/editor/variable-blocks"
import {
  DEFAULT_CHANGE_SPEED_PERCENT,
  DEFAULT_SET_SPEED_PERCENT,
  cleanSpeedPercent,
  cleanSpeedStep,
} from "@/lib/block-registry"

/**
 * Блок «Скорость»: задаёт скорость всех следующих «Ехать» и «Движение мотора»,
 * у которых нет своего модуля «Скорость %». Модуль «Прибавить» меняет её на число процентов.
 */
export function SpeedBlock({ block, errorMessage, onChange }: {
  block: WorkspaceBlock
  errorMessage?: string
  onChange: (changes: Partial<WorkspaceBlock>) => void
}) {
  const adds = Boolean(block.modules?.includes("change"))
  return (
    <div className="flex flex-col">
      <div className="flex flex-nowrap items-center min-h-[64px] px-3 py-2 gap-3">
        <span className={`inline-flex items-center gap-1.5 ${TEXT_CLASS}`}>
          <Gauge size={16} aria-hidden="true" className="shrink-0" />
          <span>{adds ? "Скорость изменить на" : "Скорость"}</span>
        </span>
        <NumberField
          label={adds ? "На сколько процентов изменить скорость" : "Скорость в процентах"}
          value={block.amount ?? (adds ? DEFAULT_CHANGE_SPEED_PERCENT : DEFAULT_SET_SPEED_PERCENT)}
          clean={(raw, fallback) => (adds ? cleanSpeedStep(raw) : cleanSpeedPercent(raw, fallback))}
          onCommit={amount => onChange({ amount })}
        />
        <span className={TEXT_CLASS}>%</span>
        <ModuleBar blockType="set-speed" block={block} subject="скорости" onChange={onChange} />
      </div>
      <BlockErrorBar errorMessage={errorMessage} />
    </div>
  )
}
