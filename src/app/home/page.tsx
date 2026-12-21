import { KitSelector } from "@/components/home/kit-selector"

// Главный экран: в центре рамка со сценой выбранного набора и стрелками смены, по краям HUD.
export default function HomeScreenPage() {
  return (
    <main className="home-screen" aria-label="Главный экран">
      <KitSelector />
    </main>
  )
}
