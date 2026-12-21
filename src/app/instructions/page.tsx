import Link from "next/link"
import { cookies } from "next/headers"
import { KitStub } from "@/components/home/kit-stub"
import { KIT_COOKIE, isKit, kitInfo, parseKit } from "@/lib/kits"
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
  // Набор берётся из выбора на главном экране; у каждого набора своя страница инструкций.
  const selected = parseKit((await cookies()).get(KIT_COOKIE)?.value)
  const kit = isKit(params.kit) ? params.kit : selected
  if (!kitInfo(kit).ready) return <KitStub kit={kit} what="Инструкции" />
  const kitParam = kit as "spike" | "ev3"
  // Темы и счётчики грузятся одновременно с карточками, а не после них.
  const sideData = Promise.all([catalogTopics(kitParam).catch(() => [] as string[])])
  let result: Awaited<ReturnType<typeof listCatalog>> = { items: [], nextCursor: null, totalCount: null }
  let error = false
  try {
    result = await listCatalog({ ...params, kit })
  } catch {
    error = true
  }
  const q = String(params.q || "").slice(0, 100)
  const topic = String(params.topic || "").slice(0, 40)
  const [topics] = await sideData
  const chipHref = (id: string, nextTopic = "") => {
    const query = new URLSearchParams()
    if (id !== selected) query.set("kit", id)
    if (q) query.set("q", q)
    if (nextTopic) query.set("topic", nextTopic)
    const text = query.toString()
    return text ? `/instructions?${text}` : "/instructions"
  }
  return (
    <main className="instruction-page">
      <h1 className="instruction-sr-title">Инструкции {kitInfo(kit).label}</h1>
      <InstructionsHudBar
        chips={[]}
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
