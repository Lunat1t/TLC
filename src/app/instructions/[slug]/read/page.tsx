import { SubscriptionGate } from "@/components/billing/subscription-gate"
import Link from "next/link"
import { notFound } from "next/navigation"
import { serverClient } from "@/lib/instructions/access"
import { publishedCard } from "@/lib/instructions/detail"
import { checkInstructionGate } from "@/lib/instructions/roadmap-gate"
import { PdfReader } from "@/components/instructions/pdf-reader"
import "../../instructions.css"

async function currentUserId() {
  try {
    const client = await serverClient()
    const { data } = await client.auth.getUser()
    return data.user?.id ?? "anon"
  } catch {
    return "anon"
  }
}

export default async function ReaderPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  // Три независимых запроса идут вместе, а не по очереди.
  const [card, gate, initialUserId] = await Promise.all([
    publishedCard(slug),
    checkInstructionGate(slug),
    currentUserId(),
  ])
  if (!card?.hasPdf) notFound()

  if (!gate.allowed) {
    if (gate.code === "not_found") notFound()
    if (gate.code === "subscription_required") {
      return (
        <main className="instruction-page instruction-detail">
          <SubscriptionGate userId="active" nextPath={`/instructions/${card.slug}`} />
        </main>
      )
    }
    const mapHref = gate.requiredKit ? `/map?kit=${encodeURIComponent(gate.requiredKit)}` : "/map"
    return (
      <main className="instruction-page instruction-detail">
        <Link href={mapHref} className="instruction-back">← На роадмап</Link>
        <section className="instruction-message" aria-label="Доступ по рангу">
          <p className="instruction-kit">{card.kit === "spike" ? "SPIKE Prime" : "LEGO EV3"}</p>
          <h1>{card.title}</h1>
          <p>{gate.message}</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "20px" }}>
            {gate.code === "unauthenticated" ? (
              <Link className="instruction-next" href={`/login?next=${encodeURIComponent(`/instructions/${card.slug}/read`)}`}>
                Войти в аккаунт
              </Link>
            ) : (
              <Link className="instruction-next" href={mapHref}>
                Открыть роадмап
              </Link>
            )}
          </div>
        </section>
      </main>
    )
  }

  return <PdfReader slug={slug} title={card.title} instructionId={card.id} kit={card.kit} initialUserId={initialUserId} />
}
