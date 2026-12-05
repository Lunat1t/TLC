// Обложка-заглушка для инструкции без картинки. Цвет выбирается по номеру сборки
// («Раптор (0340)» и «spike-prime-0340» дают один цвет), поэтому плитка, окно и
// страница инструкции выглядят одинаково, а соседние карточки не сливаются.

export const COVER_TONES = ["sky", "leaf", "berry", "sun", "lilac", "orange"] as const
export type CoverTone = (typeof COVER_TONES)[number]

// Цвета категорий блоков из theme.css: заливка и тёмные «чернила» для рисунка.
const COLORS: Record<CoverTone, { fill: string; ink: string }> = {
  sky: { fill: "#79c3dc", ink: "#12384a" },
  leaf: { fill: "#9fcf86", ink: "#21421a" },
  berry: { fill: "#ee9a9a", ink: "#541231" },
  sun: { fill: "#ffd45e", ink: "#4a3300" },
  lilac: { fill: "#d9b3ea", ink: "#3d1450" },
  orange: { fill: "#ffaa63", ink: "#4a2400" },
}

export function coverHash(seed: string): number {
  let hash = 0
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) % 9973
  return hash
}

/** Номер сборки из названия или слага, иначе сам текст. */
export function coverKey(seed: string): string {
  const codes = seed.match(/\d{4}/g)
  return codes ? codes[codes.length - 1] : seed
}

export function coverTone(seed: string): CoverTone {
  return COVER_TONES[coverHash(coverKey(seed)) % COVER_TONES.length]
}

/**
 * Плоская картинка 720×480: фон цвета категории, светлые круги и робот.
 * Текст seed в разметку не попадает, только выбранный цвет.
 */
export function coverSvg(seed: string): string {
  const { fill, ink } = COLORS[coverTone(seed)]
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 480" preserveAspectRatio="xMidYMid slice" width="720" height="480">`
    + `<rect width="720" height="480" fill="${fill}"/>`
    + `<circle cx="640" cy="40" r="170" fill="#fffdf7" fill-opacity=".22" stroke="#fffdf7" stroke-opacity=".5" stroke-width="4"/>`
    + `<circle cx="60" cy="470" r="150" fill="#fffdf7" fill-opacity=".18" stroke="#fffdf7" stroke-opacity=".4" stroke-width="4"/>`
    + `<circle cx="360" cy="240" r="118" fill="#fffdf7" fill-opacity=".35"/>`
    + `<g fill="none" stroke="${ink}" stroke-opacity=".8" stroke-width="12" stroke-linecap="round" stroke-linejoin="round">`
    + `<path d="M360 150v30"/><rect x="296" y="180" width="128" height="104" rx="26"/><path d="M340 254h40"/><path d="M296 232h-20M424 232h20"/></g>`
    + `<circle cx="360" cy="142" r="10" fill="${ink}" fill-opacity=".8"/>`
    + `<circle cx="336" cy="222" r="11" fill="${ink}" fill-opacity=".8"/><circle cx="384" cy="222" r="11" fill="${ink}" fill-opacity=".8"/>`
    + `</svg>`
}
