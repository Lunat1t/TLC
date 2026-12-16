"use client"

import { useSyncExternalStore } from "react"
import { VERTICAL_ROAD_QUERY } from "@/lib/road-layout"

function subscribe(onChange: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {}
  const media = window.matchMedia(VERTICAL_ROAD_QUERY)
  media.addEventListener("change", onChange)
  return () => media.removeEventListener("change", onChange)
}

function snapshot(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(VERTICAL_ROAD_QUERY).matches
}

/**
 * Дорога идёт сверху вниз (телефон). Раскладку меняет CSS, хук нужен только для прокрутки:
 * куда листать к рангу или месяцу и в какую сторону крутит колесо мыши.
 */
export function useVerticalRoad(): boolean {
  return useSyncExternalStore(subscribe, snapshot, () => false)
}
