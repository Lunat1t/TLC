/**
 * Наборы конструкторов на главном экране. Выбранный набор определяет фон, страницу инструкций и то,
 * куда ведёт «Начать урок». `ready` — есть настоящие уроки; у остальных пока заглушки.
 */
export const KITS = [
  { id: "spike", label: "SPIKE Prime", maker: "LEGO", ready: true },
  { id: "ev3", label: "EV3", maker: "LEGO", ready: true },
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

/** Читает набор из строки cookie (в браузере) или из значения cookie (на сервере). */
export function parseKit(value: string | null | undefined): KitId {
  const match = value?.match(new RegExp(`(?:^|;\\s*)${KIT_COOKIE}=([^;]+)`))?.[1] ?? value
  return isKit(match) ? match : DEFAULT_KIT
}

/** Куда ведёт «Начать урок»: у готовых наборов — колода, у остальных — страница-заглушка. */
export function kitLessonHref(id: KitId): string {
  return kitInfo(id).ready ? "/play" : `/kit/${id}`
}

