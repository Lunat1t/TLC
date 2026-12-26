/**
 * Наборы конструкторов на главном экране. Выбранный набор определяет фон, страницу инструкций и то,
 * куда ведёт «Начать урок». `ready` — есть настоящие уроки; у остальных пока заглушки.
 */
export const KITS = [
  { id: "spike-ev3", label: "SPIKE & EV3", maker: "LEGO", ready: true },
  { id: "wedo", label: "WeDo 2.0", maker: "LEGO", ready: false },
  { id: "arduino", label: "Arduino", maker: "Arduino", ready: false },
  { id: "vex", label: "VEX", maker: "VEX Robotics", ready: false },
] as const

export type KitId = (typeof KITS)[number]["id"]
export type KitInfo = (typeof KITS)[number]

export const DEFAULT_KIT: KitId = KITS[0].id
export const KIT_COOKIE = "bs-kit"
/** Событие вкладки: набор сменили, фон и кнопка «Начать урок» должны обновиться. */
export const KIT_EVENT = "bs-kit-changed"

export function isKit(value: unknown): value is KitId {
  return KITS.some((kit) => kit.id === value)
}

export function kitInfo(id: KitId): KitInfo {
  return KITS.find((kit) => kit.id === id) ?? KITS[0]
}

/** Приводит старые значения cookie (spike, ev3) к объединённой песочнице. */
export function normalizeKitId(value: string | null | undefined): KitId {
  if (value === "spike" || value === "ev3") return "spike-ev3"
  return isKit(value) ? value : DEFAULT_KIT
}

/** Читает набор из строки cookie (в браузере) или из значения cookie (на сервере). */
export function parseKit(value: string | null | undefined): KitId {
  const match = value?.match(new RegExp(`(?:^|;\\s*)${KIT_COOKIE}=([^;]+)`))?.[1] ?? value
  return normalizeKitId(match)
}

/** Куда ведёт «Начать урок»: у готовых наборов — колода, у остальных — страница-заглушка. */
export function kitLessonHref(id: KitId): string {
  return kitInfo(id).ready ? "/play" : `/kit/${id}`
}

