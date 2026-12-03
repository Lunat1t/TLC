// Цветовые темы оформления. Сами цвета живут в theme.css под [data-skin="…"];
// здесь только список тем и правило, где тема включается.
export const SKINS = [
  { id: "pocket", label: "Блокнот" },
  { id: "teal", label: "Бирюзовая" },
  { id: "pink", label: "Розовая" },
  { id: "yellow", label: "Жёлтая" },
  { id: "green", label: "Зелёная" },
  { id: "sky", label: "Голубая" },
  { id: "blue", label: "Синяя" },
] as const

export type SkinId = (typeof SKINS)[number]["id"]

export const DEFAULT_SKIN: SkinId = "pocket"

export function isSkinId(value: unknown): value is SkinId {
  return typeof value === "string" && SKINS.some((skin) => skin.id === value)
}

export function cleanSkin(value: unknown): SkinId {
  return isSkinId(value) ? value : DEFAULT_SKIN
}

// Тема красит только страницы с панелью. Редактор, вход и публичные
// страницы всегда в «Блокноте».
export function skinForPage(skin: unknown, appPage: boolean): SkinId {
  return appPage ? cleanSkin(skin) : DEFAULT_SKIN
}
