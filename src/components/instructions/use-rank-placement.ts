"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { isMissingRoadmapMigrationError, type RoadmapCard, type RoadmapKitId } from "@/lib/roadmap"
import { mapRpcCard } from "@/lib/roadmap-client"
import { createClient } from "@/utils/supabase/client"

export type Reward = { mechanics: number; logic: number; creativity: number }
export const DEFAULT_REWARD: Reward = { mechanics: 1, logic: 0, creativity: 0 }
export const MAX_REWARD = 20

/** Положение инструкций на карте рангов: читает карту и меняет её теми же функциями базы, что и прежний редактор. Работает только у владельца. */
export function useRankPlacement(enabled: boolean) {
  const [cards, setCards] = useState<RoadmapCard[]>([])
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [migrationPending, setMigrationPending] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const { data, error: rpcError } = await createClient().rpc("tlc_roadmap_admin_catalog")
      if (rpcError) {
        if (isMissingRoadmapMigrationError(rpcError)) { setMigrationPending(true); return }
        throw rpcError
      }
      const raw = (data as { cards?: unknown } | null)?.cards
      setCards(Array.isArray(raw) ? raw.map(mapRpcCard).filter((card): card is RoadmapCard => card !== null) : [])
    } catch { setError("Не удалось загрузить карту рангов.") }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { if (enabled) void load() }, [enabled, load])

  /** Инструкция → её карточка на карте. */
  const byInstruction = useMemo(() => {
    const map = new Map<string, RoadmapCard>()
    for (const card of cards) if (card.instructionId) map.set(card.instructionId, card)
    return map
  }, [cards])

  async function run(action: () => PromiseLike<{ error: unknown }>, failure: string) {
    setBusy(true); setError("")
    try {
      const { error: rpcError } = await action()
      if (rpcError) throw rpcError
      await load()
      return true
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : failure)
      return false
    } finally { setBusy(false) }
  }

  /** Ставит инструкцию на ранг: новая карточка или перенос/смена награды уже стоящей. */
  const place = (instructionId: string, kit: RoadmapKitId, rankIndex: number, reward: Reward) => {
    const existing = byInstruction.get(instructionId)
    return run(() => createClient().rpc("tlc_roadmap_upsert_card", {
      p_card_id: existing?.id ?? null, p_kit: existing?.kit ?? kit, p_rank_index: rankIndex, p_instruction_id: instructionId,
      p_title: existing ? existing.title.slice(0, 160) : "",
      p_mechanics_points: reward.mechanics, p_logic_points: reward.logic, p_creativity_points: reward.creativity,
    }), "Не удалось поставить инструкцию на карту.")
  }

  const remove = (instructionId: string) => {
    const existing = byInstruction.get(instructionId)
    if (!existing) return Promise.resolve(false)
    return run(() => createClient().rpc("tlc_roadmap_delete_card", { p_card_id: existing.id }), "Не удалось убрать инструкцию с карты.")
  }

  return { cards, byInstruction, loading, busy, error, migrationPending, place, remove }
}
