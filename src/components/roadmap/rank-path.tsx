"use client"

import * as React from "react"
import { Check, Lock, X } from "lucide-react"
import type { KitRoadmapState } from "@/lib/roadmap"
import { rankGoal, roadSteps, type RoadStep } from "@/lib/rank-path"
import { RankIcon } from "./rank-icon"
import { SkillMark } from "./skill-mark"
import "./rank-path.css"

function stepStatus(step: RoadStep, totalPoints: number): string {
  if (step.status === "current") return "Сейчас"
  if (step.status === "passed") return "Получена"
  return step.points !== null ? `Ещё ${Math.max(0, step.points - totalPoints)}` : "Скоро"
}

/**
 * Окно на весь экран, как уровень в игре: сверху все ранги, крупно — три ступени одного ранга.
 * Открывается на ранге ученика, другие ранги выбираются нажатием сверху.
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
  const viewed = selected ?? state.unlockedRank
  const mine = viewed === state.unlockedRank
  const tier = state.tiers[viewed]
  const nextTier = state.tiers[viewed + 1]
  const allSteps = roadSteps(state)
  const steps = allSteps.filter(step => step.rankIndex === viewed)
  const current = allSteps.find(step => step.status === "current")

  // При каждом открытии показывается ранг ученика.
  React.useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    const observer = new MutationObserver(() => {
      if (dialog.open) setSelected(null)
    })
    observer.observe(dialog, { attributes: true, attributeFilter: ["open"] })
    return () => observer.disconnect()
  }, [ref])

  return (
    <dialog ref={ref} className="rank-path" aria-label="Путь по рангам">
      <header className="rank-path-head">
        <div>
          <h2>Путь по рангам</h2>
          <p>{kitLabel} · очков: <strong>{state.totalPoints}</strong></p>
        </div>
        <button type="button" aria-label="Закрыть путь по рангам" className="rank-path-close" onClick={() => ref.current?.close()}>
          <X size={22} aria-hidden="true" />
        </button>
      </header>

      <nav className="rank-path-ranks" aria-label="Все ранги">
        {state.tiers.map(item => (
          <button
            key={item.rankIndex}
            type="button"
            aria-pressed={viewed === item.rankIndex}
            aria-current={item.rankIndex === state.unlockedRank ? "step" : undefined}
            data-locked={item.rankIndex > state.unlockedRank || undefined}
            onClick={() => setSelected(item.rankIndex)}
          >
            <RankIcon index={item.rankIndex} size={34} />
            <span>{item.rankName}</span>
            <em>{item.rankIndex === state.unlockedRank ? "ты тут" : ""}</em>
          </button>
        ))}
      </nav>

      <section className="rank-path-stage">
        <h3>
          {mine ? `Ты здесь: ${state.rankLabel}` : tier.rankName}
          <small>{mine ? `Ранг ${viewed + 1} из ${state.tiers.length}` : viewed < state.unlockedRank ? "Ранг пройден" : "Пока закрыт"}</small>
        </h3>
        <div className="rank-path-road">
          <ol>
            {steps.map(step => (
              <li
                key={step.label}
                data-state={step.status}
                aria-current={step.status === "current" ? "step" : undefined}
                style={{ "--filled": `${step.filled * 100}%` } as React.CSSProperties}
              >
                <span className="rank-path-here">{step.status === "current" ? "Ты здесь" : ""}</span>
                <span className="rank-path-medal">
                  <RankIcon index={step.rankIndex} size={step.status === "current" ? 80 : 56} />
                  {step.status !== "current" && (
                    <span className="rank-path-mark" aria-hidden="true">
                      {step.status === "locked" ? <Lock size={14} /> : <Check size={16} strokeWidth={3} />}
                    </span>
                  )}
                </span>
                <strong>Ступень {step.division}</strong>
                <span className="rank-path-status">{stepStatus(step, state.totalPoints)}</span>
              </li>
            ))}
          </ol>
          {nextTier && (
            <button
              type="button"
              className="rank-path-gate"
              data-locked={nextTier.rankIndex > state.unlockedRank || undefined}
              onClick={() => setSelected(nextTier.rankIndex)}
            >
              <RankIcon index={nextTier.rankIndex} size={52} />
              <span>Дальше <strong>{nextTier.rankName}</strong></span>
            </button>
          )}
        </div>
      </section>

      <footer className="rank-path-foot">
        <div className="rank-path-goal">
          <p aria-live="polite">{rankGoal(state, viewed)}</p>
          {mine && state.nextStep && current && (
            <span
              className="rank-path-progress"
              role="progressbar"
              aria-label={`Путь до ступени «${state.nextStep.label}»`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(current.filled * 100)}
            >
              <span style={{ width: `${current.filled * 100}%` }} />
            </span>
          )}
        </div>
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
