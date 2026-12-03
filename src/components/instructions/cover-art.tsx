import { Bot, Car, Cog, Puzzle, Rocket, Zap, type LucideIcon } from "lucide-react"
import { coverStyle } from "@/lib/instructions/cover-tone"

const ICONS: LucideIcon[] = [Bot, Cog, Rocket, Car, Puzzle, Zap]

/** Цветная обложка-заглушка: фон по палитре блоков, мягкие круги и значок сборки. */
export function CoverArt({ seed, large = false }: { seed: string; large?: boolean }) {
  const { tone, icon } = coverStyle(seed)
  const Icon = ICONS[icon] ?? Bot
  return (
    <div className={"cover-art" + (large ? " is-large" : "")} data-tone={tone} aria-hidden="true">
      <span className="cover-art-ring is-a" />
      <span className="cover-art-ring is-b" />
      <span className="cover-art-ring is-c" />
      <Icon className="cover-art-icon" strokeWidth={1.8} />
    </div>
  )
}
