import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'

const migration = readFileSync(new URL('../supabase/migrations/20261211180000_catalog_topic_filter.sql', import.meta.url), 'utf8')
const catalog = readFileSync(new URL('../src/lib/instructions/catalog.ts', import.meta.url), 'utf8')

test('фильтр каталога по тегу выбирает карточки в базе, а не просматривает первые страницы', () => {
  assert.match(migration, /search_instruction_cards_by_topic/)
  assert.match(migration, /p_topic = any \(i\.topics\)/)
  assert.match(migration, /grant execute on function public\.search_instruction_cards_by_topic[\s\S]*to anon, authenticated/)
  assert.match(catalog, /search_instruction_cards_by_topic/)
  assert.doesNotMatch(catalog, /allCards|TOPIC_MAX_PAGES/)
})
