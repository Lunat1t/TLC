export interface BoardEntry {
  id: string
  name: string
  points: number
}

export interface BoardRow<T extends BoardEntry> {
  entry: T
  /** Место в таблице: у учеников с одинаковыми очками место общее (1, 1, 3). */
  place: number
}

/** Таблица лидеров класса: больше очков выше, при равенстве по алфавиту. */
export function buildLeaderboard<T extends BoardEntry>(entries: readonly T[]): BoardRow<T>[] {
  const sorted = [...entries].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, "ru") || a.id.localeCompare(b.id))
  return sorted.map((entry, index) => {
    const tieStart = sorted.findIndex((other) => other.points === entry.points)
    void index
    return { entry, place: tieStart + 1 }
  })
}
