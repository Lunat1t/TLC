import Link from "next/link"
import { Search } from "lucide-react"
import { TopicFilter } from "@/components/instructions/topic-filter"
import { InstructionCatalogCards } from "@/components/instructions/instruction-catalog-cards"
import { getServerEntitlements } from "@/lib/billing/server"
import { catalogView } from "@/lib/instructions/catalog-view"
import { catalogTopics, listCatalog } from "@/lib/instructions/catalog"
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
  const sideData = Promise.all([catalogTopics(kitParam).catch(() => [] as string[])])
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
  const [topics] = await sideData
  const chips = [
    { id: "", label: "Все" },
    { id: "spike", label: "SPIKE Prime" },
    { id: "ev3", label: "EV3" },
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
      <h1 className="instruction-sr-title">{kit === "spike" ? "LEGO SPIKE Prime" : kit === "ev3" ? "LEGO EV3" : "Инструкции LEGO"}</h1>
      <div className="instruction-toolbar">
        <nav className="instruction-chips" aria-label="Набор LEGO">
          {chips.map((chip) => (
            <Link key={chip.id || "all"} href={chipHref(chip.id, topic)} className="instruction-chip" aria-current={kit === chip.id ? "page" : undefined}>
              {chip.label}
            </Link>
          ))}
        </nav>
        <TopicFilter topics={topics.map((name) => ({ name, href: chipHref(kit, name) }))} active={topic} resetHref={chipHref(kit)} />
        <form action="/instructions" className="instruction-search" role="search">
          {kit && <input type="hidden" name="kit" value={kit} />}
          {topic && <input type="hidden" name="topic" value={topic} />}
          <input name="q" type="search" defaultValue={q} placeholder="Найти сборку" aria-label="Найти сборку" />
          <button type="submit" aria-label="Найти"><Search size={18} aria-hidden="true" /></button>
        </form>
      </div>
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
