import { KitSelector } from "@/components/home/kit-selector"

// Главный экран: сверху ряд плиток наборов, под ним большой экран выбранного, по краям HUD.
export default function HomeScreenPage() {
  return (
    <main className="home-screen" aria-label="Главный экран">
      <KitSelector />
    </main>
  )
}
