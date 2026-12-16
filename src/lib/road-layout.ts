/**
 * Только на телефоне «дороги» идут сверху вниз, а не слева направо: лента рангов, дорога сезона
 * и лента класса. На компьютере и планшете, в том числе планшете в книжной ориентации, они остаются
 * горизонтальными (так решил владелец, 16.12.2026). Самые узкие планшеты начинаются с 600 px
 * (Android 7"), iPad в книжной — от 744 px, телефоны в книжной — до ~480 px. Телефон, повёрнутый боком,
 * шире 600 px и тоже получает горизонтальную дорогу, которая на низком экране помещается лучше.
 * Это же число стоит в `@media` их CSS-файлов, совпадение проверяет `tests/road-layout.test.ts`.
 */
export const VERTICAL_ROAD_MAX_WIDTH = 599

export const VERTICAL_ROAD_QUERY = `(max-width: ${VERTICAL_ROAD_MAX_WIDTH}px)`

/** Файлы стилей, в которых есть вертикальная раскладка дороги. */
export const VERTICAL_ROAD_STYLES = [
  "src/components/ranks/rank-ribbon.css",
  "src/components/season/season-road.css",
  "src/components/students/class-ribbon.css",
] as const
