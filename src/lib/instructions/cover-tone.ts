// Обложка-заглушка для инструкции без картинки: цвет и значок выбираются по названию,
// чтобы одинаковые серые плитки не сливались, а одна и та же сборка всегда выглядела одинаково.

export const COVER_TONES = ["sky", "leaf", "berry", "sun", "lilac", "orange"] as const
export type CoverTone = (typeof COVER_TONES)[number]
export const COVER_ICON_COUNT = 6

export function coverHash(seed: string): number {
  let hash = 0
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) % 9973
  return hash
}

export function coverStyle(seed: string): { tone: CoverTone; icon: number } {
  const hash = coverHash(seed)
  return { tone: COVER_TONES[hash % COVER_TONES.length], icon: coverHash(`icon:${seed}`) % COVER_ICON_COUNT }
}
