import type { CatalogCard } from "./types.ts"

export const MAX_TOPICS = 12
export const MAX_TOPIC_LENGTH = 40
/** Значение фильтра «карточки без тегов». */
export const NO_TOPIC = "\u0000none"

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** Тег без лишних пробелов; пустая строка, если тег не подходит. */
export function cleanTopic(value: unknown): string {
  const text = String(value ?? "").replace(/\s+/g, " ").trim()
  return text.length > MAX_TOPIC_LENGTH ? "" : text
}

function uniqueTopics(values: readonly unknown[]): string[] {
  return [...new Set(values.map(cleanTopic).filter(Boolean))]
}

/** Новый список тегов карточки: сначала убираем `remove`, потом дописываем `add` в конец. Порядок остальных не меняется. */
export function applyTopicChange(topics: readonly string[], add: readonly string[], remove: readonly string[]): string[] {
  const removed = new Set(remove)
  const kept = topics.filter((name) => !removed.has(name))
  return [...new Set([...kept, ...uniqueTopics(add)])]
}

/** Разбор тела запроса «изменить теги у нескольких карточек». Бросает Error с понятным текстом. */
export function parseTopicChange(body: unknown): { ids: string[]; add: string[]; remove: string[] } {
  const raw = (body && typeof body === "object" ? body : {}) as Record<string, unknown>
  const list = (value: unknown) => (Array.isArray(value) ? value : [])
  const ids = [...new Set(list(raw.ids).map(String))]
  if (ids.length < 1 || ids.length > 1000 || ids.some((id) => !uuidPattern.test(id))) throw new Error("Выберите от 1 до 1000 карточек.")
  const add = uniqueTopics(list(raw.add))
  const remove = uniqueTopics(list(raw.remove))
  if ([...list(raw.add), ...list(raw.remove)].some((value) => String(value ?? "").trim() !== "" && cleanTopic(value) === "")) {
    throw new Error("Тег должен быть не длиннее 40 символов.")
  }
  if (add.length === 0 && remove.length === 0) throw new Error("Укажите, какие теги добавить или убрать.")
  if (add.length > MAX_TOPICS) throw new Error("Можно добавить не более 12 тегов за раз.")
  return { ids, add, remove }
}

export type TopicCount = { name: string; count: number }

/** Все теги каталога со счётчиками: частые первыми, при равенстве по алфавиту. */
export function countTopics(cards: readonly Pick<CatalogCard, "topics">[]): TopicCount[] {
  const counts = new Map<string, number>()
  for (const card of cards) for (const name of new Set(card.topics)) counts.set(name, (counts.get(name) ?? 0) + 1)
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ru"))
}

export type ManagerFilter = { query: string; kit: "" | "spike" | "ev3"; topic: string }

/** Карточки под поиск, набор и выбранный тег (`NO_TOPIC` — без тегов). */
export function filterManagerCards<T extends Pick<CatalogCard, "title" | "slug" | "summary" | "kit" | "topics">>(cards: readonly T[], filter: ManagerFilter): T[] {
  const words = filter.query.toLowerCase().split(/\s+/).filter(Boolean)
  return cards.filter((card) => {
    if (filter.kit && card.kit !== filter.kit) return false
    if (filter.topic === NO_TOPIC ? card.topics.length > 0 : filter.topic && !card.topics.includes(filter.topic)) return false
    if (words.length === 0) return true
    const text = `${card.title} ${card.slug} ${card.summary ?? ""} ${card.topics.join(" ")}`.toLowerCase()
    return words.every((word) => text.includes(word))
  })
}

/** Оттенок тега 0..359: «случайный», но один и тот же для одного названия, поэтому цвет не меняется между экранами и входами. Хэш FNV-1a с перемешиванием, чтобы похожие названия не попадали в соседние оттенки. */
export function topicHue(name: string): number {
  let hash = 2166136261
  for (const char of name) hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619) >>> 0
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507) >>> 0
  hash = Math.imul(hash ^ (hash >>> 13), 3266489909) >>> 0
  return ((hash ^ (hash >>> 16)) >>> 0) % 360
}
