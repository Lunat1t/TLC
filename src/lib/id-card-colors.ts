/** Готовые цвета ID-карты. Цвет берётся из палитры рангов, новых произвольных цветов нет. */
export const CARD_COLORS = [
  { id: "rank", label: "По рангу" },
  { id: "bronze", label: "Бронза", rank: 1 },
  { id: "steel", label: "Сталь", rank: 2 },
  { id: "gold", label: "Золото", rank: 3 },
  { id: "sky", label: "Небо", rank: 4 },
  { id: "mint", label: "Мята", rank: 5 },
  { id: "rose", label: "Роза", rank: 6 },
  { id: "lilac", label: "Сирень", rank: 7 },
] as const

export type CardColorId = (typeof CARD_COLORS)[number]["id"]

export const DEFAULT_CARD_COLOR: CardColorId = "rank"

/** Неизвестное или повреждённое значение превращается в цвет по умолчанию. */
export function normalizeCardColor(value: unknown): CardColorId {
  const found = CARD_COLORS.find((color) => color.id === value)
  return found ? found.id : DEFAULT_CARD_COLOR
}

/** Номер ранга, по палитре которого красится карта; null — нейтральный цвет (у карты без ранга). */
export function cardColorRank(id: CardColorId, studentRank: number | null): number | null {
  const found = CARD_COLORS.find((color) => color.id === id)
  if (found && "rank" in found) return found.rank
  return studentRank
}
