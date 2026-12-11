/**
 * Режимы игры: «Путь к славе» и «Свободные инструкции»; новые режимы добавляются в этот список,
 * а выбранный запоминается на устройстве. Название у режима рабочее и может поменяться.
 */
export const PLAY_MODES = [
  { id: "glory-road", title: "Путь к славе", blurb: "Колода роботов по твоему рангу" },
  { id: "free-instructions", title: "Свободные инструкции", blurb: "Сам выбираешь, что собирать" },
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
