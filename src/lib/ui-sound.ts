// Короткие тихие звуки интерфейса. Синтезируются в браузере, файлов нет.
// Выключатель хранится на устройстве: звук — свойство планшета, а не аккаунта.

export type UiSound = "tap" | "open" | "stamp"

// Нота: частота (Гц), начало и длительность (с).
type Note = readonly [frequency: number, start: number, duration: number]

export const UI_SOUNDS: Record<UiSound, readonly Note[]> = {
  tap: [[660, 0, 0.06]],
  open: [[523, 0, 0.08], [784, 0.07, 0.11]],
  stamp: [[196, 0, 0.09], [392, 0.06, 0.14]],
}

// Громкость намеренно низкая: в классе играют сразу несколько планшетов.
export const UI_SOUND_VOLUME = 0.05

const STORAGE_KEY = "bs-ui-sounds"

type Storage = Pick<globalThis.Storage, "getItem" | "setItem">

function deviceStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage
  } catch {
    return null
  }
}

export function soundsEnabled(storage: Storage | null = deviceStorage()): boolean {
  return storage?.getItem(STORAGE_KEY) !== "off"
}

export function setSoundsEnabled(on: boolean, storage: Storage | null = deviceStorage()): void {
  try {
    storage?.setItem(STORAGE_KEY, on ? "on" : "off")
  } catch {
    // Хранилище может быть недоступно в приватном режиме — тогда звук просто остаётся включённым.
  }
}

let context: AudioContext | null = null

export function playUiSound(name: UiSound): void {
  if (typeof window === "undefined" || !soundsEnabled()) return
  try {
    const Ctor = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return
    context ??= new Ctor()
    if (context.state === "suspended") void context.resume()
    const now = context.currentTime
    for (const [frequency, start, duration] of UI_SOUNDS[name]) {
      const osc = context.createOscillator()
      const gain = context.createGain()
      osc.type = "sine"
      osc.frequency.value = frequency
      gain.gain.setValueAtTime(0, now + start)
      gain.gain.linearRampToValueAtTime(UI_SOUND_VOLUME, now + start + 0.01)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + duration)
      osc.connect(gain).connect(context.destination)
      osc.start(now + start)
      osc.stop(now + start + duration + 0.02)
    }
  } catch {
    // Звук — украшение: ошибка аудио не должна мешать работе.
  }
}
