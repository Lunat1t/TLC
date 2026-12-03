import Link from "next/link"
import { Sparkles, Map, Home } from "lucide-react"

export default function BattlePassPage() {
  return (
    <main className="grid min-h-full place-items-center bg-[#faf5ec] p-5 sm:p-10 text-[#242221]">
      <section className="battle-pass-card mx-auto grid max-w-xl gap-5 rounded-md border border-2 border-[#1d1b1a] bg-white p-7 sm:p-9  text-center shadow-[3px_3px_0_#1d1b1a]">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-[var(--bs-tint)] text-[var(--bs-action-text)]">
          <Sparkles size={28} aria-hidden="true" />
        </div>
        <span className="mx-auto inline-flex items-center rounded-full bg-[var(--bs-reward)] px-3 py-1 text-xs font-extrabold text-[var(--bs-on-reward)]">
          Скоро
        </span>
        <h1 className="text-3xl font-bold tracking-tight">Батл пас</h1>
        <p className="text-sm sm:text-base leading-relaxed text-[#6a645b]">
          Скоро здесь появятся задания и награды за сборку и программирование.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/map"
            className="game-btn inline-flex min-h-[44px] items-center gap-2 px-5 py-2.5 text-sm"
          >
            <Map size={17} aria-hidden="true" />
            Открыть роадмап
          </Link>
          <Link
            href="/projects"
            className="game-btn-soft inline-flex min-h-[44px] items-center gap-2 px-5 py-2.5 text-sm"
          >
            <Home size={17} aria-hidden="true" />
            К проектам
          </Link>
        </div>
      </section>
    </main>
  )
}
