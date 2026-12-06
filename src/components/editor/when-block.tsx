import React from "react"
import { Zap } from "lucide-react"
import { BlockErrorBar } from "@/components/editor/controller-blocks"

/**
 * Блок «Когда»: шапка события. Овал для датчика или переменной стоит справа;
 * действия под блоком запускаются каждый раз, когда условие становится верным.
 */
export function WhenBlock({
  conditionSlot,
  errorMessage,
}: {
  /** Овал для датчика или переменной. */
  conditionSlot: React.ReactNode
  errorMessage?: string
}) {
  return (
    <div className="flex flex-col">
      <div className="flex flex-nowrap items-center min-h-[58px] px-5 gap-3">
        <span className="inline-flex items-center gap-1.5 text-[16px] font-bold whitespace-nowrap tracking-tight">
          <Zap size={16} aria-hidden="true" className="shrink-0" />
          <span>Когда</span>
        </span>
        {conditionSlot}
      </div>
      <BlockErrorBar errorMessage={errorMessage} />
    </div>
  )
}
