/**
 * Наборы конструкторов на главном экране. Выбранный набор определяет фон, страницу инструкций и то,
 * куда ведёт «Начать урок». `ready` — есть настоящие уроки; у остальных пока заглушки.
 */
export const KITS = [
  { id: "spike", label: "SPIKE Prime", maker: "LEGO", ready: true, tags: ["6 портов", "Блоки и Python"] },
  { id: "ev3", label: "EV3", maker: "LEGO", ready: true, tags: ["4+4 порта", "Блоки и Python"] },
  { id: "wedo", label: "WeDo 2.0", maker: "LEGO", ready: false, tags: ["2 порта", "Блоки"] },
  { id: "arduino", label: "Arduino", maker: "Arduino", ready: false, tags: ["Платы", "C++"] },
  { id: "vex", label: "VEX", maker: "VEX Robotics", ready: false, tags: ["V5", "21 порт"] },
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

/** Временные варианты стиля слайдера на главном экране: владелец выбирает один. */
export const KIT_STYLES = [
  { id: "cards", label: "Карточка" },
  { id: "cardname", label: "С подписью" },
  { id: "cardwhite", label: "Белая" },
  { id: "cardsticker", label: "Стикер" },
  { id: "cardtilt", label: "Наклон" },
  { id: "cardtall", label: "Высокая" },
  { id: "cardghost", label: "Буква" },
  { id: "cardinfo", label: "С метками" },
  { id: "cardclear", label: "Прозрачная" },
] as const
export type KitStyle = (typeof KIT_STYLES)[number]["id"]
