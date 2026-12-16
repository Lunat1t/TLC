/**
 * Режимы игры: «Путь к прайму», «Песочница» и «Миссии»; новые режимы добавляются в этот список,
 * а выбранный запоминается на устройстве. Название у режима рабочее и может поменяться.
 */
export const PLAY_MODES = [
  {
    id: "glory-road", title: "Путь к прайму", icon: "trophy", color: "#fbbf24",
    blurb: "Колода роботов по твоему рангу",
    hint: "Тебе выдаётся колода роботов, открытых твоим рангом. Собирай их по инструкциям, получай опыт и открывай новые ранги.",
  },
  {
    id: "free-instructions", title: "Песочница", icon: "compass", color: "#38bdf8",
    blurb: "Сам выбираешь, что собирать",
    hint: "Весь каталог инструкций доступен сразу: выбирай любого робота и собирай в своём темпе, без рангов и колоды.",
  },
  {
    id: "missions", title: "Миссии", icon: "target", color: "#f472b6",
    blurb: "Выбери миссию из трёх карт",
    hint: "Вытяни три карты и выбери миссию. Собери робота и программу на её тему и сдай учителю вместе с программой. Он поставит оценки за механику, логику и творчество.",
  },
] as const

export type PlayModeId = (typeof PLAY_MODES)[number]["id"]

export const DEFAULT_PLAY_MODE: PlayModeId = PLAY_MODES[0].id
export const PLAY_MODE_KEY = "bs-play-mode"
/** Событие вкладки: режим сменили, подписи на экране должны обновиться. */
export const PLAY_MODE_EVENT = "bs-play-mode-changed"

export function isPlayMode(value: unknown): value is PlayModeId {
  return PLAY_MODES.some((mode) => mode.id === value)
}

export function playModeTitle(id: PlayModeId): string {
  return PLAY_MODES.find((mode) => mode.id === id)?.title ?? PLAY_MODES[0].title
}

export function readPlayMode(storage: Pick<Storage, "getItem"> | null | undefined): PlayModeId {
  try {
    const saved = storage?.getItem(PLAY_MODE_KEY)
    return isPlayMode(saved) ? saved : DEFAULT_PLAY_MODE
  } catch {
    return DEFAULT_PLAY_MODE
  }
}

export function savePlayMode(storage: Pick<Storage, "setItem"> | null | undefined, id: PlayModeId): void {
  try {
    storage?.setItem(PLAY_MODE_KEY, id)
  } catch {
    // Хранилище может быть закрыто: режим просто не запомнится.
  }
}
