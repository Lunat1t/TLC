import { unstable_cache } from "next/cache"
import { createPublicClient } from "@/utils/supabase/public"
import { InstructionError } from "./access"
import { asKit } from "./validation"
import type { CatalogCard, Kit } from "./types"

interface CatalogRow extends CatalogCard { cover_asset_id: string | null; has_pdf: boolean; published_at: string }
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function decodeCursor(cursor?: string | null) {
  if (!cursor) return { time: null, id: null }
  try {
    const raw = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as { time: string; id: string }
    if (!uuidPattern.test(raw.id) || !Number.isFinite(Date.parse(raw.time))) throw new Error("invalid")
    return { time: raw.time, id: raw.id }
  } catch {
    throw new InstructionError(400, "invalid_cursor", "Неверная страница каталога.")
  }
}

const TOPIC_MAX_PAGES = 15

/** Все карточки набора и запроса: страницы каталога подряд, пока они есть. */
async function allCards(kit: Kit | null, q: string) {
  const items: CatalogCard[] = []
  let after: { time: string | null; id: string | null } = { time: null, id: null }
  for (let page = 0; page < TOPIC_MAX_PAGES; page++) {
    const result = await cachedCatalog(kit, q, after.time, after.id)
    items.push(...result.items)
    if (!result.nextCursor) break
    after = decodeCursor(result.nextCursor)
  }
  return items
}

/** Темы набора, самые частые первыми: из них на странице строятся кнопки. Один лёгкий запрос, не обход всего каталога. */
const cachedTopics = unstable_cache(async (kit: Kit | null) => {
  let query = createPublicClient().from("instructions").select("topics").eq("status", "published").limit(2000)
  if (kit) query = query.eq("kit", kit)
  const { data, error } = await query
  if (error) throw new InstructionError(503, "catalog_unavailable", "Каталог временно недоступен.")
  const count = new Map<string, number>()
  for (const row of (data || []) as { topics: string[] | null }[]) for (const name of new Set(row.topics || [])) count.set(name, (count.get(name) ?? 0) + 1)
  return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ru")).map(([name]) => name)
}, ["instruction-catalog-topics-v1"], { revalidate: 300, tags: ["instruction-catalog"] })

export async function catalogTopics(kitInput?: string | null): Promise<string[]> {
  return cachedTopics(kitInput ? asKit(kitInput) : null)
}

export async function listCatalog(input: { kit?: string | null; q?: string | null; cursor?: string | null; topic?: string | null }) {
  const kit: Kit | null = input.kit ? asKit(input.kit) : null
  const q = String(input.q || "").trim().slice(0, 100)
  const topic = String(input.topic || "").trim().slice(0, 40)
  if (topic) {
    const items = (await allCards(kit, q)).filter((item) => item.topics.includes(topic))
    return { items, nextCursor: null, totalCount: items.length }
  }
  const after = decodeCursor(input.cursor)
  return cachedCatalog(kit, q, after.time, after.id)
}

const cachedCatalog = unstable_cache(async (kit: Kit | null, q: string, afterTime: string | null, afterId: string | null) => {
  const client = createPublicClient()
  const { data, error } = await client.rpc("search_instruction_cards", {
    p_kit: kit,
    p_query: q || null,
    p_after_time: afterTime,
    p_after_id: afterId,
    p_limit: 21,
  })
  if (error) throw new InstructionError(503, "catalog_unavailable", "Каталог временно недоступен.")
  const rows = (data || []) as CatalogRow[]
  const items: CatalogCard[] = rows.slice(0, 20).map((row) => ({
    id: row.id, slug: row.slug, title: row.title, summary: row.summary,
    kit: row.kit, topics: row.topics || [], coverAssetId: row.cover_asset_id,
    hasPdf: row.has_pdf === true,
  }))
  const last = rows[19]
  const nextCursor = rows.length > 20 && last
    ? Buffer.from(JSON.stringify({ time: last.published_at, id: last.id }), "utf8").toString("base64url")
    : null

  // Show an accurate count on the first unfiltered catalogue page. Counting
  // published records is permitted by the same RLS policy as the cards.
  let totalCount: number | null = null
  if (!q && !afterTime) {
    let countQuery = client.from("instructions")
      .select("id", { count: "exact", head: true })
      .eq("status", "published")
    if (kit) countQuery = countQuery.eq("kit", kit)
    const { count, error: countError } = await countQuery
    if (!countError && typeof count === "number") totalCount = count
  }
  return { items, nextCursor, totalCount }
}, ["published-instruction-catalog-v1"], { revalidate: 60, tags: ["instruction-catalog"] })

/** Published card counts for the kit chips; cached like the catalogue itself. */
export const catalogCounts = unstable_cache(async () => {
  const client = createPublicClient()
  const count = async (kit: Kit | null) => {
    let query = client.from("instructions").select("id", { count: "exact", head: true }).eq("status", "published")
    if (kit) query = query.eq("kit", kit)
    const { count: value, error } = await query
    return !error && typeof value === "number" ? value : null
  }
  const [all, spike, ev3] = await Promise.all([count(null), count("spike"), count("ev3")])
  return { all, spike, ev3 }
}, ["instruction-catalog-counts-v1"], { revalidate: 60, tags: ["instruction-catalog"] })
