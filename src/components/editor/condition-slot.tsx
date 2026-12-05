import React from "react"
import type { WorkspaceBlock } from "@/lib/workspace"
import { SensorBlock } from "@/components/editor/controller-blocks"
import { VariableCheckBlock } from "@/components/editor/variable-blocks"

type SensorBlockProps = React.ComponentProps<typeof SensorBlock>

/**
 * Овал для условия (датчик или переменная) в шапке блока («Если» и цикл «Пока»).
 * Пока датчика нет, показывает пустой слот; во время перетаскивания датчика
 * прячет его, а слот подсвечивает при наведении.
 */
export function ConditionSlot({
  conditionBlock,
  dragging,
  snapping,
  errorMessage,
  liveReady,
  sensorDistances,
  sensorTelemetry,
  sensorPorts,
  onChange,
  onRemove,
  onStartDrag,
  variableNames,
  variableValues,
}: {
  conditionBlock?: WorkspaceBlock
  dragging: boolean
  snapping: boolean
  errorMessage?: string
  liveReady: boolean
  sensorDistances: SensorBlockProps["sensorDistances"]
  sensorTelemetry: SensorBlockProps["sensorTelemetry"]
  sensorPorts?: SensorBlockProps["ports"]
  onChange: (changes: Partial<WorkspaceBlock>) => void
  onRemove: () => void
  onStartDrag: NonNullable<SensorBlockProps["onStartDrag"]>
  variableNames: readonly string[]
  variableValues?: Record<string, number>
}) {
  if (conditionBlock?.type === "var-check" && !dragging) {
    return (
      <div className="relative flex items-center shrink-0">
        <VariableCheckBlock
          block={conditionBlock}
          slotted
          names={variableNames}
          current={variableValues?.[conditionBlock.variable ?? ""]}
          onChange={onChange}
          onRemove={onRemove}
          onStartDrag={onStartDrag}
        />
      </div>
    )
  }
  if (conditionBlock && !dragging) {
    return (
      <div className="relative flex items-center shrink-0">
        <SensorBlock
          block={conditionBlock}
          slotted
          liveReady={liveReady}
          sensorDistances={sensorDistances}
          sensorTelemetry={sensorTelemetry}
          ports={sensorPorts}
          errorMessage={errorMessage}
          onChange={onChange}
          onRemoveFromCondition={onRemove}
          onStartDrag={onStartDrag}
        />
      </div>
    )
  }
  return (
    <span
      role="region"
      aria-label="Слот для условия"
      className={`w-[88px] h-[32px] shrink-0 rounded-full border shadow-inner transition-colors ${
        snapping
          ? "border-2 border-dashed border-[#fbbf24] bg-[#fef3c7]/45"
          : "bg-[#605a52]/55 border-white/25"
      }`}
    />
  )
}
