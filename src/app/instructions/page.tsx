import Link from "next/link"
import { InstructionsHudBar } from "@/components/instructions/instructions-hud-bar"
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
      <InstructionsHudBar
        chips={chips.map((chip) => ({ ...chip, href: chipHref(chip.id, topic) }))}
        kit={kit}
        topics={topics.map((name) => ({ name, href: chipHref(kit, name) }))}
        topic={topic}
        resetHref={chipHref(kit)}
        q={q}
      />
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
        topic={topic}
        totalCount={result.totalCount}
        previewOnly={view === "preview"}
        guest={!userId}
      />
    </main>
  )
}
