/**
 * На узком экране (телефон в книжной ориентации) «дороги» идут сверху вниз, а не слева направо:
 * лента рангов, дорога сезона и лента класса. Это же число стоит в `@media` их CSS-файлов,
 * совпадение проверяет `tests/road-layout.test.ts`.
 */
export const VERTICAL_ROAD_MAX_WIDTH = 640

export const VERTICAL_ROAD_QUERY = `(max-width: ${VERTICAL_ROAD_MAX_WIDTH}px)`

/** Файлы стилей, в которых есть вертикальная раскладка дороги. */
export const VERTICAL_ROAD_STYLES = [
  "src/components/ranks/rank-ribbon.css",
  "src/components/season/season-road.css",
  "src/components/students/class-ribbon.css",
] as const
