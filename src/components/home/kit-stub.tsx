import { kitInfo, type KitId } from "@/lib/kits"
import "./kit-selector.css"

/** Заглушка для наборов, у которых ещё нет уроков и инструкций. Фон берёт цвет набора. */
export function KitStub({ kit, what }: { kit: KitId; what: string }) {
  const info = kitInfo(kit)
  return (
    <main className="kit-stub" data-kit={kit}>
      <h1>{what}: {info.label}</h1>
      <p>Скоро здесь появятся сборки для набора {info.label}.</p>
    </main>
  )
}
