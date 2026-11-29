"use client"

import * as React from "react"
import { Check, ChevronLeft, ChevronRight, Lock, X } from "lucide-react"
import type { KitRoadmapState } from "@/lib/roadmap"
import { roadSteps, type RoadStep } from "@/lib/rank-path"
import { RankIcon } from "./rank-icon"
import { SkillMark } from "./skill-mark"
import "./rank-path.css"

function stepStatus(step: RoadStep, totalPoints: number): string {
  if (step.status === "current") return "Ты здесь"
  if (step.status === "passed") return "Получен"
  return step.points !== null ? `Ещё ${Math.max(0, step.points - totalPoints)}` : "Скоро"
}

/**
 * Окно на весь экран: дорога по всем ступеням слева направо, как в игре.
 * Первая ступень ранга крупная, вторая и третья поменьше. Нажатие на ступень показывает, что нужно, чтобы её получить.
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
  const steps = roadSteps(state)
  const currentIndex = steps.findIndex(step => step.status === "current")
  const chosenIndex = selected ?? currentIndex
  const chosen = steps[chosenIndex]
  const chosenTier = state.tiers[chosen.rankIndex]

  const reveal = React.useCallback((index: number, behavior: ScrollBehavior) => {
    track.current
      ?.querySelector(`[data-index="${index}"]`)
      ?.scrollIntoView({ inline: "center", block: "nearest", behavior })
  }, [])

  // При каждом открытии дорога начинается с текущей ступени ученика.
  React.useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    const observer = new MutationObserver(() => {
      if (!dialog.open) return
      setSelected(null)
      reveal(currentIndex, "auto")
    })
    observer.observe(dialog, { attributes: true, attributeFilter: ["open"] })
    return () => observer.disconnect()
  }, [ref, reveal, currentIndex])

  const select = (index: number) => {
    const next = Math.max(0, Math.min(steps.length - 1, index))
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
        <button type="button" className="rank-path-button rank-path-arrow" aria-label="Предыдущая ступень" disabled={chosenIndex === 0} onClick={() => select(chosenIndex - 1)}>
          <ChevronLeft size={24} aria-hidden="true" />
        </button>
        <ol ref={track} className="rank-path-track">
          {steps.map((step, index) => (
            <li
              key={step.label}
              data-index={index}
              data-size={step.division === 1 ? "rank" : "step"}
              data-state={step.status === "passed" ? "unlocked" : step.status}
              style={{ "--filled": `${step.filled * 100}%` } as React.CSSProperties}
            >
              <button
                type="button"
                aria-pressed={chosenIndex === index}
                aria-current={step.status === "current" ? "step" : undefined}
                onClick={() => select(index)}
              >
                <span className="rank-path-medal">
                  <RankIcon index={step.rankIndex} size={step.status === "current" ? 112 : 88} />
                  <span className="rank-path-mark" aria-hidden="true">
                    {step.status === "locked" ? <Lock size={14} /> : <Check size={16} strokeWidth={3} />}
                  </span>
                </span>
                <strong>{step.label}</strong>
                <span className="rank-path-status">{stepStatus(step, state.totalPoints)}</span>
              </button>
            </li>
          ))}
        </ol>
        <button type="button" className="rank-path-button rank-path-arrow" aria-label="Следующая ступень" disabled={chosenIndex === steps.length - 1} onClick={() => select(chosenIndex + 1)}>
          <ChevronRight size={24} aria-hidden="true" />
        </button>
      </div>

      <footer className="rank-path-foot">
        <p aria-live="polite">
          <strong>{chosen.label}.</strong>{" "}
          {chosen.status === "current" && state.nextStep && state.nextStep.points > state.totalPoints
            ? `До ступени «${state.nextStep.label}» осталось очков: ${state.nextStep.points - state.totalPoints}. `
            : ""}
          {chosenTier.cards.length === 0
            ? "Роботы для этого ранга пока не добавлены."
            : chosen.status !== "locked"
              ? `${chosen.status === "passed" ? "Ступень получена. " : ""}Роботов в ранге: ${chosenTier.cards.length}.`
              : chosen.points !== null
                ? `Набери ${chosen.points} очков, осталось ${Math.max(0, chosen.points - state.totalPoints)}. Роботов в ранге: ${chosenTier.cards.length}.`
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
