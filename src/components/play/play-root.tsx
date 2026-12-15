"use client"

import { useEffect, useState } from "react"
import { DeckView } from "@/components/play/deck-view"
import { KnowledgeGate } from "@/components/play/knowledge-gate"
import { MissionsView } from "@/components/missions/missions-view"
import { DEFAULT_PLAY_MODE, PLAY_MODE_EVENT, readPlayMode, type PlayModeId } from "@/lib/play-mode"

/**
 * Страница `/play`: что на ней видно, решает режим из «Смены режима». «Миссии» открываются сразу, без теста «Знание»:
 * тест относится к колоде роботов. Остальные режимы — как раньше: тест и колода.
 */
export function PlayRoot() {
  const [mode, setMode] = useState<PlayModeId>(DEFAULT_PLAY_MODE)
  useEffect(() => {
    const sync = () => setMode(readPlayMode(window.localStorage))
    sync()
    window.addEventListener(PLAY_MODE_EVENT, sync)
    return () => window.removeEventListener(PLAY_MODE_EVENT, sync)
  }, [])

  if (mode === "missions") return <MissionsView />
  return (
    <KnowledgeGate>
      <DeckView />
    </KnowledgeGate>
  )
}
