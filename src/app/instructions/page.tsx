import Link from "next/link"
import { InstructionCatalogCards } from "@/components/instructions/instruction-catalog-cards"
import { getServerEntitlements } from "@/lib/billing/server"
import { catalogView } from "@/lib/instructions/catalog-view"
import { listCatalog } from "@/lib/instructions/catalog"
import "./instructions.css"

export default async function InstructionsPage({
  searchParams,
}: {
  searchParams: Promise<{ kit?: string; q?: string; cursor?: string }>
}) {
  const { userId, entitlements } = await getServerEntitlements()
  const view = catalogView(userId, entitlements.canAccessLearning)
  const params = await searchParams
  let result: Awaited<ReturnType<typeof listCatalog>> = { items: [], nextCursor: null, totalCount: null }
  let error = false
  try {
    result = await listCatalog(params)
  } catch {
    error = true
  }
  const kit = params.kit === "spike" || params.kit === "ev3" ? params.kit : ""
  const q = String(params.q || "").slice(0, 100)
  return (
    <main className="instruction-page">
      <header className="instruction-catalog-heading">
        <div>
          <p>БИБЛИОТЕКА СБОРОК</p>
          <h1>{kit === "spike" ? "LEGO SPIKE Prime" : kit === "ev3" ? "LEGO EV3" : "Инструкции LEGO"}</h1>
        </div>
        {result.totalCount !== null && <strong className="instruction-catalog-total">{result.totalCount} инструкций</strong>}
      </header>
      <form action="/instructions" className="instruction-filters">
        <label>
          Набор
          <select name="kit" defaultValue={kit}>
            <option value="">Все наборы</option>
            <option value="spike">SPIKE Prime</option>
            <option value="ev3">EV3</option>
          </select>
        </label>
        <label>
          Поиск
          <input name="q" type="search" defaultValue={q} placeholder="Название или тема" />
        </label>
        <button type="submit">Найти</button>
        {(kit || q) && <Link href="/instructions">Сбросить</Link>}
      </form>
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
