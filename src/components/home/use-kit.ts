"use client"

import { useSyncExternalStore } from "react"
import { DEFAULT_KIT, KIT_COOKIE, KIT_EVENT, parseKit, type KitId } from "@/lib/kits"

function subscribe(onChange: () => void) {
  window.addEventListener(KIT_EVENT, onChange)
  return () => window.removeEventListener(KIT_EVENT, onChange)
}

/** Выбранный набор: хранится в cookie, чтобы его видел и сервер (страница инструкций). */
export function useKit(): KitId {
  return useSyncExternalStore(subscribe, () => parseKit(document.cookie), () => DEFAULT_KIT)
}

export function saveKit(id: KitId): void {
  document.cookie = `${KIT_COOKIE}=${id}; path=/; max-age=31536000; samesite=lax`
  window.dispatchEvent(new Event(KIT_EVENT))
}
