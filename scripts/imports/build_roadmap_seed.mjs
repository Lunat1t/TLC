#!/usr/bin/env node
/**
 * Собирает два SQL-файла для базы из списка инструкций и числа страниц:
 *   pdf-page-counts-<дата>.sql   — записывает instruction_assets.page_count;
 *   roadmap-ranks-<дата>.sql     — расставляет роботов без карточки по рангам (формула из src/lib/roadmap-suggest.ts).
 * Уже стоящие на карте роботы не трогаются (on conflict do nothing): их ранги ставил учитель.
 * Внимание: карточка с рангом выше первого закрывает робота для учеников, пока они не достигнут ранга.
 *
 * Запуск: node --experimental-strip-types scripts/imports/build_roadmap_seed.mjs list.json pages.json <папка> <дата>
 * list.json: [{"s": "slug", "k": "spike|ev3"}, ...]; pages.json: {"slug": страниц}.
 */
import fs from "node:fs"
import path from "node:path"
import { suggestPlacements } from "../../src/lib/roadmap-suggest.ts"

const [listPath, pagesPath, outDir, stamp] = process.argv.slice(2)
if (!listPath || !pagesPath || !outDir || !stamp) {
  console.error("Использование: node --experimental-strip-types scripts/imports/build_roadmap_seed.mjs list.json pages.json <папка> <дата>")
  process.exit(2)
}

const items = JSON.parse(fs.readFileSync(listPath, "utf8"))
const pages = JSON.parse(fs.readFileSync(pagesPath, "utf8"))
const text = (value) => `'${String(value).replace(/'/g, "''")}'`

const withPages = items.filter((item) => Number.isInteger(pages[item.s]) && pages[item.s] > 0)
const countRows = withPages.map((item) => `  (${text(item.s)}, ${pages[item.s]})`)
fs.writeFileSync(path.join(outDir, `pdf-page-counts-${stamp}.sql`), [
  "-- Число страниц текущих PDF. Нужна миграция 20261128160000_roadmap_table.sql.",
  "-- Значения посчитаны scripts/imports/count_pdf_pages.mjs по файлам на Google Drive.",
  "update public.instruction_assets a",
  "set page_count = v.pages",
  "from (values",
  countRows.join(",\n"),
  ") as v(slug, pages)",
  "join public.instructions i on i.slug = v.slug",
  "where a.instruction_id = i.id and a.kind = 'document' and a.is_current;",
  "",
].join("\n"))

const rankRows = []
for (const kit of ["spike", "ev3"]) {
  const kitItems = withPages.filter((item) => item.k === kit)
  const bySlug = new Map(kitItems.map((item) => [item.s, item]))
  const placements = suggestPlacements(kitItems.map((item) => ({ id: item.s, pages: pages[item.s] })))
  const counters = new Map()
  for (const placement of placements) {
    const order = counters.get(placement.rankIndex) ?? 0
    counters.set(placement.rankIndex, order + 1)
    const item = bySlug.get(placement.id)
    rankRows.push(`  (${text(item.s)}, ${text(kit)}, ${placement.rankIndex}, ${order}, ${placement.mechanicsPoints}, ${placement.logicPoints}, ${placement.creativityPoints})`)
  }
}
fs.writeFileSync(path.join(outDir, `roadmap-ranks-${stamp}.sql`), [
  "-- Стартовая расстановка роботов по рангам по числу страниц инструкции (формула в src/lib/roadmap-suggest.ts).",
  "-- Роботы, которые уже стоят на карте, не меняются. Ранг выше первого закрывает робота для учеников до достижения ранга.",
  "with source(slug, kit, rank_index, ord, mechanics, logic, creativity) as (",
  " values",
  rankRows.join(",\n"),
  "), base as (",
  "  select s.*, i.id as instruction_id",
  "  from source s",
  "  join public.instructions i on i.slug = s.slug and i.kit = s.kit and i.status = 'published'",
  ")",
  "insert into tlc_learning.roadmap_cards (kit, rank_index, position, instruction_id, title, mechanics_points, logic_points, creativity_points)",
  "select b.kit, b.rank_index,",
  "  coalesce((select max(c.position) + 1 from tlc_learning.roadmap_cards c where c.kit = b.kit and c.rank_index = b.rank_index), 0) + b.ord,",
  "  b.instruction_id, '', b.mechanics, b.logic, b.creativity",
  "from base b",
  "on conflict (kit, instruction_id) where instruction_id is not null do nothing;",
  "",
].join("\n"))
console.log(`Страниц: ${countRows.length}, карточек в предложении: ${rankRows.length}`)
