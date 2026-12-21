import { KitSelector } from "@/components/home/kit-selector"

// Главный экран: в центре ряд наборов (SPIKE, EV3, WeDo, Arduino, VEX), по краям HUD.
export default function HomeScreenPage() {
  return (
    <main className="home-screen" aria-label="Главный экран">
      <KitSelector />
    </main>
  )
}
