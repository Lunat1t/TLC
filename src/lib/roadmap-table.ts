import type { RoadmapCard, RoadmapKitId } from "./roadmap.ts"
import { rankNames } from "./student-level.ts"

export const MAX_POINTS = 20

export interface TableRow {
  id: string
  slug: string
  title: string
  code: string | null
  pages: number | null
}

/** Место робота на карте. rankIndex = null — робота на карте нет. */
export interface Placement {
  rankIndex: number | null
  mechanics: number
  logic: number
  creativity: number
}

export interface BulkItem {
  instruction_id: string
  rank_index: number | null
  mechanics_points: number
  logic_points: number
  creativity_points: number
}

export const EMPTY_PLACEMENT: Placement = { rankIndex: null, mechanics: 1, logic: 0, creativity: 0 }

const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii"]

/** Четырёхзначный номер из названия «Робот (0263)» или из слага «spike-prime-0263». */
export function instructionCode(title: string, slug: string): string | null {
  return title.match(/\((\d{4})\)/)?.[1] ?? slug.match(/(\d{4})$/)?.[1] ?? null
}

export function placementsFromCards(cards: RoadmapCard[], kit: string): Record<string, Placement> {
  const result: Record<string, Placement> = {}
  for (const card of cards) {
    if (card.kit !== kit || !card.instructionId) continue
    result[card.instructionId] = {
      rankIndex: card.rankIndex,
      mechanics: card.mechanicsPoints,
      logic: card.logicPoints,
      creativity: card.creativityPoints,
    }
  }
  return result
}

export function placementOf(map: Record<string, Placement>, id: string): Placement {
  return map[id] ?? EMPTY_PLACEMENT
}

export function samePlacement(a: Placement, b: Placement): boolean {
  if (a.rankIndex !== b.rankIndex) return false
  if (a.rankIndex === null) return true
  return a.mechanics === b.mechanics && a.logic === b.logic && a.creativity === b.creativity
}

function validPoint(value: number) {
  return Number.isInteger(value) && value >= 0 && value <= MAX_POINTS
}

/** Строка с рангом должна давать хотя бы одно очко, иначе сервер её отклонит. */
export function placementProblem(p: Placement): string | null {
  if (p.rankIndex === null) return null
  if (!validPoint(p.mechanics) || !validPoint(p.logic) || !validPoint(p.creativity)) {
    return `Очки — целые числа от 0 до ${MAX_POINTS}.`
  }
  if (p.mechanics + p.logic + p.creativity < 1) return "Нужно хотя бы одно очко."
  return null
}

export function changedRows(
  rows: TableRow[],
  saved: Record<string, Placement>,
  draft: Record<string, Placement>,
): TableRow[] {
  return rows.filter((row) => !samePlacement(placementOf(saved, row.id), placementOf(draft, row.id)))
}

/** Новые карточки в ранге встают по порядку массива, поэтому простых роботов отправляем первыми. */
export function toBulkItems(changed: TableRow[], draft: Record<string, Placement>): BulkItem[] {
  return [...changed]
    .sort((a, b) => (a.pages ?? Infinity) - (b.pages ?? Infinity) || a.slug.localeCompare(b.slug))
    .map((row) => {
      const p = placementOf(draft, row.id)
      return {
        instruction_id: row.id,
        rank_index: p.rankIndex,
        mechanics_points: p.rankIndex === null ? 0 : p.mechanics,
        logic_points: p.rankIndex === null ? 0 : p.logic,
        creativity_points: p.rankIndex === null ? 0 : p.creativity,
      }
    })
}

/** Ранг из текста: название, номер 1–8 или римская цифра. Пусто и «—» — без ранга; undefined — не понял. */
export function parseRank(value: string): number | null | undefined {
  const text = value.trim().toLowerCase().replace(/ё/g, "е")
  if (text === "" || text === "-" || text === "—" || text === "без ранга") return null
  const byName = rankNames.findIndex((name) => name.toLowerCase().replace(/ё/g, "е") === text)
  if (byName >= 0) return byName
  if (/^\d+$/.test(text)) {
    const n = Number(text)
    return n >= 1 && n <= rankNames.length ? n - 1 : undefined
  }
  const roman = ROMAN.indexOf(text)
  return roman >= 0 ? roman : undefined
}

export function rankLabel(rankIndex: number | null): string {
  return rankIndex === null ? "" : rankNames[rankIndex] ?? ""
}

const EXPORT_HEADER = ["Номер", "Название", "Страниц", "Ранг", "Механика", "Логика", "Творчество"]

/** Табуляция вставляется в Excel, Google Таблицы и Notion по ячейкам. */
export function placementsToText(rows: TableRow[], draft: Record<string, Placement>): string {
  const lines = [EXPORT_HEADER.join("\t")]
  for (const row of rows) {
    const p = placementOf(draft, row.id)
    const onMap = p.rankIndex !== null
    lines.push([
      row.code ?? row.slug,
      row.title.replace(/[\t\r\n]+/g, " "),
      row.pages ?? "",
      rankLabel(p.rankIndex),
      onMap ? p.mechanics : "",
      onMap ? p.logic : "",
      onMap ? p.creativity : "",
    ].join("\t"))
  }
  return lines.join("\n")
}

function splitLine(line: string, delimiter: string): string[] {
  const cells: string[] = []
  let cell = ""
  let quoted = false
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i]
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') { cell += '"'; i += 1 }
      else if (char === '"') quoted = false
      else cell += char
    } else if (char === '"') quoted = true
    else if (char === delimiter) { cells.push(cell); cell = "" }
    else cell += char
  }
  cells.push(cell)
  return cells.map((value) => value.trim())
}

function detectDelimiter(text: string): string {
  if (text.includes("\t")) return "\t"
  const semicolons = (text.match(/;/g) ?? []).length
  const commas = (text.match(/,/g) ?? []).length
  return semicolons >= commas && semicolons > 0 ? ";" : ","
}

type Column = "key" | "rank" | "mechanics" | "logic" | "creativity" | "ignore"

function columnOf(header: string): Column {
  const text = header.trim().toLowerCase().replace(/ё/g, "е")
  if (/^(номер|№|код|slug)/.test(text)) return "key"
  if (text.startsWith("ранг") || text === "rank") return "rank"
  if (text.startsWith("механ")) return "mechanics"
  if (text.startsWith("логик")) return "logic"
  if (text.startsWith("творч")) return "creativity"
  return "ignore"
}

export interface ParsedPlacements {
  placements: Record<string, Placement>
  applied: number
  problems: string[]
}

/**
 * Разбирает вставленную таблицу. Робота ищут по номеру или слагу, остальные колонки — по заголовку.
 * Без заголовка берётся порядок экспорта. Пустые очки у робота с рангом оставляют прежние значения.
 */
export function parsePlacementText(
  text: string,
  rows: TableRow[],
  draft: Record<string, Placement>,
): ParsedPlacements {
  const result: ParsedPlacements = { placements: {}, applied: 0, problems: [] }
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== "")
  if (lines.length === 0) return result
  const delimiter = detectDelimiter(text)
  let columns: Column[] = EXPORT_HEADER.map(columnOf)
  let first = 0
  const firstCells = splitLine(lines[0], delimiter)
  if (firstCells.some((cell) => columnOf(cell) === "rank")) {
    columns = firstCells.map(columnOf)
    first = 1
  }
  const byKey = new Map<string, TableRow>()
  for (const row of rows) {
    if (row.code) byKey.set(row.code, row)
    byKey.set(row.slug.toLowerCase(), row)
  }

  for (let index = first; index < lines.length; index += 1) {
    const cells = splitLine(lines[index], delimiter)
    const label = `Строка ${index + 1}`
    const get = (column: Column) => {
      const at = columns.indexOf(column)
      return at >= 0 ? cells[at] ?? "" : ""
    }
    const key = get("key").trim()
    const row = byKey.get(key) ?? byKey.get(key.toLowerCase())
    if (!row) { result.problems.push(`${label}: робот «${key}» не найден.`); continue }
    const rank = parseRank(get("rank"))
    if (rank === undefined) { result.problems.push(`${label}: непонятный ранг «${get("rank")}».`); continue }
    const current = placementOf(result.placements[row.id] ? result.placements : draft, row.id)
    const next: Placement = { ...current, rankIndex: rank }
    if (rank !== null) {
      for (const field of ["mechanics", "logic", "creativity"] as const) {
        const raw = get(field).trim()
        if (raw !== "") next[field] = Number(raw)
      }
      const problem = placementProblem(next)
      if (problem) { result.problems.push(`${label}: ${problem}`); continue }
    }
    result.placements[row.id] = next
    result.applied += 1
  }
  return result
}

/** Карточки для расчёта сводки по рангам из черновика: те же пороги, что видит ученик (computeKitRoadmapState). */
export function placementCards(rows: TableRow[], draft: Record<string, Placement>, kit: RoadmapKitId): RoadmapCard[] {
  const cards: RoadmapCard[] = []
  for (const row of rows) {
    const p = placementOf(draft, row.id)
    if (p.rankIndex === null) continue
    cards.push({
      id: row.id,
      kit,
      rankIndex: p.rankIndex,
      position: 0,
      instructionId: row.id,
      instructionSlug: row.slug,
      title: row.title,
      summary: "",
      coverAssetId: null,
      hasPdf: true,
      mechanicsPoints: p.mechanics,
      logicPoints: p.logic,
      creativityPoints: p.creativity,
    })
  }
  return cards
}
