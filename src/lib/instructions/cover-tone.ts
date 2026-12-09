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
  const stars = [[60, 50], [190, 110], [300, 40], [470, 90], [560, 30], [90, 330], [640, 400], [420, 440], [230, 420]]
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.4" fill="#fff" fill-opacity=".8"/>`).join("")
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 480" preserveAspectRatio="xMidYMid slice" width="720" height="480">`
    + `<rect width="720" height="480" fill="#0b1233"/>`
    + stars
    + `<circle cx="590" cy="130" r="120" fill="${fill}"/>`
    + `<circle cx="560" cy="100" r="120" fill="#0b1233" fill-opacity=".28"/>`
    + `<ellipse cx="590" cy="130" rx="190" ry="34" fill="none" stroke="${fill}" stroke-opacity=".75" stroke-width="7" transform="rotate(-16 590 130)"/>`
    + `<circle cx="90" cy="400" r="56" fill="${fill}" fill-opacity=".45"/>`
    + `<g fill="none" stroke="#e8efff" stroke-opacity=".95" stroke-width="12" stroke-linecap="round" stroke-linejoin="round">`
    + `<path d="M330 170v30"/><rect x="266" y="200" width="128" height="104" rx="26"/><path d="M310 274h40"/><path d="M266 252h-20M394 252h20"/></g>`
    + `<circle cx="330" cy="162" r="10" fill="${fill}"/>`
    + `<circle cx="306" cy="242" r="11" fill="${fill}"/><circle cx="354" cy="242" r="11" fill="${fill}"/>`
    + `<path d="M296 304v34M364 304v34" stroke="#e8efff" stroke-opacity=".95" stroke-width="12" stroke-linecap="round"/>`
    + `<ellipse cx="330" cy="352" rx="120" ry="14" fill="${ink}" fill-opacity=".55"/>`
    + `</svg>`
}
