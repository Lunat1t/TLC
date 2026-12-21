import Link from "next/link"
import { KitSelector } from "@/components/home/kit-selector"
import { KIT_STYLES, type KitStyle } from "@/lib/kits"

// Главный экран: в центре ряд наборов (SPIKE, EV3, WeDo, Arduino, VEX), по краям HUD.
// Варианты карточки (`?style=…`) временные, пока владелец не выберет один; без параметра виден обычный экран.
export default async function HomeScreenPage({ searchParams }: { searchParams: Promise<{ style?: string }> }) {
  const { style } = await searchParams
  const picked = KIT_STYLES.find((item) => item.id === style)?.id
  const variant: KitStyle = picked ?? "cards"
  return (
    <main className="home-screen" aria-label="Главный экран">
      <KitSelector variant={variant} />
      {picked && (
        <nav className="kit-style-switch" aria-label="Стиль карточек (временно)">
          {KIT_STYLES.map((item, index) => (
            <Link key={item.id} href={`/home?style=${item.id}`} replace aria-current={item.id === variant ? "true" : undefined}>
              {index + 1}. {item.label}
            </Link>
          ))}
        </nav>
      )}
    </main>
  )
}
