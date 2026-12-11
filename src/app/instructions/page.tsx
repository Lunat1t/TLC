import Link from "next/link"
import { Search } from "lucide-react"
import { InstructionCatalogCards } from "@/components/instructions/instruction-catalog-cards"
import { getServerEntitlements } from "@/lib/billing/server"
import { catalogView } from "@/lib/instructions/catalog-view"
import { catalogCounts, catalogTopics, listCatalog } from "@/lib/instructions/catalog"
import "./instructions.css"

export default async function InstructionsPage({
  searchParams,
}: {
  searchParams: Promise<{ kit?: string; q?: string; cursor?: string; topic?: string }>
}) {
  const { userId, entitlements } = await getServerEntitlements()
  const view = catalogView(userId, entitlements.canAccessLearning)
  const params = await searchParams
  const kitParam = params.kit === "spike" || params.kit === "ev3" ? params.kit : null
  // Темы и счётчики грузятся одновременно с карточками, а не после них.
  const sideData = Promise.all([
    catalogTopics(kitParam).catch(() => [] as string[]),
    catalogCounts().catch(() => ({ all: null, spike: null, ev3: null })),
  ])
  let result: Awaited<ReturnType<typeof listCatalog>> = { items: [], nextCursor: null, totalCount: null }
  let error = false
  try {
    result = await listCatalog(params)
  } catch {
    error = true
  }
  const kit = params.kit === "spike" || params.kit === "ev3" ? params.kit : ""
  const q = String(params.q || "").slice(0, 100)
  const topic = String(params.topic || "").slice(0, 40)
  const [topics, counts] = await sideData
  const chips = [
    { id: "", label: "Все", count: counts.all },
    { id: "spike", label: "SPIKE Prime", count: counts.spike },
    { id: "ev3", label: "EV3", count: counts.ev3 },
  ] as const
  const chipHref = (id: string, nextTopic = "") => {
    const query = new URLSearchParams()
    if (id) query.set("kit", id)
    if (q) query.set("q", q)
    if (nextTopic) query.set("topic", nextTopic)
    const text = query.toString()
    return text ? `/instructions?${text}` : "/instructions"
  }
  return (
    <main className="instruction-page">
      <header className="instruction-catalog-heading">
        <div>
          <h1>{kit === "spike" ? "LEGO SPIKE Prime" : kit === "ev3" ? "LEGO EV3" : "Инструкции LEGO"}</h1>
        </div>
        {result.totalCount !== null && <strong className="instruction-catalog-total">{result.totalCount} инструкций</strong>}
      </header>
      <div className="instruction-toolbar">
        <nav className="instruction-chips" aria-label="Набор LEGO">
          {chips.map((chip) => (
            <Link key={chip.id || "all"} href={chipHref(chip.id)} className="instruction-chip" aria-current={kit === chip.id ? "page" : undefined}>
              {chip.label}
              {chip.count !== null && <span>{chip.count}</span>}
            </Link>
          ))}
        </nav>
        <form action="/instructions" className="instruction-search" role="search">
          {kit && <input type="hidden" name="kit" value={kit} />}
          {topic && <input type="hidden" name="topic" value={topic} />}
          <input name="q" type="search" defaultValue={q} placeholder="Найти сборку" aria-label="Найти сборку" />
          <button type="submit" aria-label="Найти"><Search size={18} aria-hidden="true" /></button>
        </form>
      </div>
      {topics.length > 0 && (
        <nav className="instruction-chips instruction-topic-chips" aria-label="Тема">
          <Link href={chipHref(kit)} className="instruction-chip" aria-current={topic ? undefined : "page"}>Все темы</Link>
          {topics.map((name) => (
            <Link key={name} href={chipHref(kit, name)} className="instruction-chip" aria-current={topic === name ? "page" : undefined}>{name}</Link>
          ))}
        </nav>
      )}
      {view === "preview" && (
        <p role="status" className="instruction-message">
          {userId ? (
            <>
              Бесплатный просмотр каталога. Чтобы читать инструкции и скачивать PDF, <Link href="/billing">оформите подписку</Link> или{" "}
              <Link href="/join">введите код школы</Link>.
            </>
          ) : (
            <>
              Бесплатный просмотр каталога. Чтобы читать инструкции и скачивать PDF, <Link href="/login?next=/instructions">войдите</Link> или{" "}
              <Link href="/register">зарегистрируйтесь</Link>.
            </>
          )}
        </p>
      )}
      {error && (
        <p role="alert" className="instruction-message">
          Каталог пока недоступен. Попробуйте позже.
        </p>
      )}
      {!error && result.items.length === 0 && (
        <p className="instruction-message">
          Инструкции не найдены. Измените запрос или <Link href="/instructions">сбросьте фильтр</Link>.
        </p>
      )}
      <InstructionCatalogCards
        items={result.items}
        nextCursor={result.nextCursor}
        kit={kit}
        query={q}
        totalCount={result.totalCount}
        previewOnly={view === "preview"}
        guest={!userId}
      />
    </main>
  )
}
