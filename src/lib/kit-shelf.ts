import { KITS, isKit, kitInfo, type KitId, type KitInfo } from "./kits.ts"

/** Ключ localStorage: наборы в порядке последнего запуска, новые первыми. */
export const KIT_RECENT_KEY = "bs-kit-recent"

/**
 * Наборы в верхнем ряду главного экрана. Пока нет «Библиотеки класса», в ряду готовые наборы и выбранный,
 * даже если он ещё не готов (чтобы выбор было видно). Последний запущенный стоит первым, как на консоли.
 */
export function shelfKits(recent: readonly KitId[], selected: KitId): KitId[] {
  const onShelf = KITS.filter((kit) => kit.ready || kit.id === selected).map((kit) => kit.id as KitId)
  const rank = (id: KitId) => {
    const at = recent.indexOf(id)
    return at === -1 ? recent.length + onShelf.indexOf(id) : at
  }
  return [...onShelf].sort((a, b) => rank(a) - rank(b))
}

/** Запуск набора поднимает его в начало списка недавних. */
export function pushRecent(recent: readonly KitId[], id: KitId): KitId[] {
  return [id, ...recent.filter((item) => item !== id)]
}

/** Читает список недавних из строки localStorage; мусор и неизвестные наборы отбрасываются. */
export function parseRecent(raw: string | null | undefined): KitId[] {
  try {
    const list: unknown = JSON.parse(raw ?? "[]")
    if (!Array.isArray(list)) return []
    return list.filter(isKit).filter((id, i, all) => all.indexOf(id) === i)
  } catch {
    return []
  }
}

/** Все наборы по производителям для раздела «Все наборы», в порядке реестра. */
export function kitsByMaker(): { maker: string; kits: KitInfo[] }[] {
  const groups: { maker: string; kits: KitInfo[] }[] = []
  for (const kit of KITS) {
    const group = groups.find((item) => item.maker === kit.maker)
    if (group) group.kits.push(kitInfo(kit.id))
    else groups.push({ maker: kit.maker, kits: [kitInfo(kit.id)] })
  }
  return groups
}
