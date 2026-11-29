"use client"

import * as React from "react"
import { Check, ChevronLeft, ChevronRight, Lock, X } from "lucide-react"
import type { KitRoadmapState, RoadmapTierSummary } from "@/lib/roadmap"
import { pathProgress } from "@/lib/rank-path"
import { RankIcon } from "./rank-icon"
import { SkillMark } from "./skill-mark"
import "./rank-path.css"

function tierStatus(tier: RoadmapTierSummary): string {
  if (tier.current) return "Ты здесь"
  if (tier.unlocked) return "Получен"
  return tier.pointsNeeded !== null ? `Ещё ${tier.pointsNeeded}` : "Скоро"
}

/**
 * Окно на весь экран: путь по рангам слева направо, как в игре.
 * Нажатие на ранг показывает, что нужно, чтобы его получить.
 */
export function RankPathDialog({
  ref,
  state,
  kitLabel,
}: {
  ref: React.RefObject<HTMLDialogElement | null>
  state: KitRoadmapState
  kitLabel: string
}) {
  const [selected, setSelected] = React.useState<number | null>(null)
  const track = React.useRef<HTMLOListElement>(null)
  const chosen = state.tiers[selected ?? state.unlockedRank]

  const reveal = React.useCallback((rank: number, behavior: ScrollBehavior) => {
    track.current
      ?.querySelector(`[data-rank="${rank}"]`)
      ?.scrollIntoView({ inline: "center", block: "nearest", behavior })
  }, [])

  // При каждом открытии путь начинается с текущего ранга ученика.
  React.useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    const observer = new MutationObserver(() => {
      if (!dialog.open) return
      setSelected(null)
      reveal(state.unlockedRank, "auto")
    })
    observer.observe(dialog, { attributes: true, attributeFilter: ["open"] })
    return () => observer.disconnect()
  }, [ref, reveal, state.unlockedRank])

  const select = (rank: number) => {
    const next = Math.max(0, Math.min(state.tiers.length - 1, rank))
    setSelected(next)
    reveal(next, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth")
  }

  return (
    <dialog ref={ref} className="rank-path" aria-label="Путь по рангам">
      <header className="rank-path-head">
        <div>
          <h2>Путь по рангам</h2>
          <p>{kitLabel} · очков: <strong>{state.totalPoints}</strong></p>
        </div>
        <button type="button" aria-label="Закрыть путь по рангам" className="rank-path-button" onClick={() => ref.current?.close()}>
          <X size={22} aria-hidden="true" />
        </button>
      </header>

      <div className="rank-path-stage">
        <button type="button" className="rank-path-button rank-path-arrow" aria-label="Предыдущий ранг" disabled={chosen.rankIndex === 0} onClick={() => select(chosen.rankIndex - 1)}>
          <ChevronLeft size={24} aria-hidden="true" />
        </button>
        <ol ref={track} className="rank-path-track">
          {state.tiers.map((tier, index) => (
            <li
              key={tier.rankIndex}
              data-rank={tier.rankIndex}
              data-state={tier.current ? "current" : tier.unlocked ? "unlocked" : "locked"}
              style={{ "--filled": `${pathProgress(state, index) * 100}%` } as React.CSSProperties}
            >
              <button
                type="button"
                aria-pressed={chosen.rankIndex === tier.rankIndex}
                aria-current={tier.current ? "step" : undefined}
                onClick={() => select(tier.rankIndex)}
              >
                <span className="rank-path-medal">
                  <RankIcon index={tier.rankIndex} size={tier.current ? 112 : 88} />
                  <span className="rank-path-mark" aria-hidden="true">
                    {tier.unlocked ? <Check size={16} strokeWidth={3} /> : <Lock size={14} />}
                  </span>
                </span>
                <strong>{tier.current ? state.rankLabel : tier.rankName}</strong>
                <span className="rank-path-status">{tierStatus(tier)}</span>
              </button>
            </li>
          ))}
        </ol>
        <button type="button" className="rank-path-button rank-path-arrow" aria-label="Следующий ранг" disabled={chosen.rankIndex === state.tiers.length - 1} onClick={() => select(chosen.rankIndex + 1)}>
          <ChevronRight size={24} aria-hidden="true" />
        </button>
      </div>

      <footer className="rank-path-foot">
        <p aria-live="polite">
          <strong>{chosen.current ? state.rankLabel : chosen.rankName}.</strong>{" "}
          {chosen.current && state.nextStep && state.nextStep.points > state.totalPoints
            ? `До ступени «${state.nextStep.label}» осталось очков: ${state.nextStep.points - state.totalPoints}. `
            : ""}
          {chosen.cards.length === 0
            ? "Роботы для этого ранга пока не добавлены."
            : chosen.unlocked
              ? `Ранг открыт. Роботов в нём: ${chosen.cards.length}.`
              : chosen.pointsNeeded !== null
                ? `Набери ${chosen.threshold} очков, осталось ${chosen.pointsNeeded}. Роботов в ранге: ${chosen.cards.length}.`
                : "Сначала должны открыться предыдущие ранги."}
        </p>
        <ul aria-label="Уровни навыков">
          {state.skillLevels.map(skill => (
            <li key={skill.id}>
              <SkillMark id={skill.id} size={18} />
              <span>{skill.label}</span>
              <strong>ур. {skill.level}</strong>
            </li>
          ))}
        </ul>
      </footer>
    </dialog>
  )
}
