"use client"

import * as React from "react"
import { Check, Lock, X } from "lucide-react"
import type { KitRoadmapState } from "@/lib/roadmap"
import { rankXp } from "@/lib/rank-path"
import { RankIcon } from "./rank-icon"
import "./rank-path.css"

/**
 * Окно на весь экран, как уровень в игре: сверху все ранги, крупно — значок выбранного и полоска опыта до следующего.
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
  const xp = rankXp(state, viewed)
  const status = mine ? "current" : viewed < state.unlockedRank ? "passed" : "locked"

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
          <p>{kitLabel} · опыт: <strong>{state.totalPoints}</strong></p>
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
          {mine ? `Ты здесь: ${tier.rankName}` : tier.rankName}
          <small>{mine ? `Ранг ${viewed + 1} из ${state.tiers.length}` : viewed < state.unlockedRank ? "Ранг пройден" : "Пока закрыт"}</small>
        </h3>
        <div className="rank-path-road">
          <div className="rank-path-spot" data-state={status}>
            <span className="rank-path-here">{mine ? "Ты здесь" : ""}</span>
            <span className="rank-path-medal">
              <RankIcon index={viewed} size={mine ? 132 : 112} />
              {!mine && (
                <span className="rank-path-mark" aria-hidden="true">
                  {status === "locked" ? <Lock size={18} /> : <Check size={20} strokeWidth={3} />}
                </span>
              )}
            </span>
            <strong>{tier.rankName}</strong>
          </div>
          <div
            className="rank-path-progress"
            role="img"
            aria-label={xp.passed ? "Ранг пройден" : `Опыт ${state.totalPoints}${xp.target === null ? "" : ` из ${xp.target}`}`}
          >
            {xp.scale !== null && (
              <span style={{ width: `${(state.totalPoints / xp.scale) * 100}%`, background: "var(--bs-reward)" }} />
            )}
          </div>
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
          <p className="rank-path-skills">
            Опыт даёт то, что ты делаешь с роботами:{" "}
            {state.skillLevels.map((skill, i) => (
              <React.Fragment key={skill.id}>{i > 0 && " · "}{skill.label} <strong>{skill.points}</strong></React.Fragment>
            ))}
          </p>
          <p className="rank-path-xp" aria-hidden="true">
            {xp.passed ? "" : <><strong>{state.totalPoints}</strong>{xp.target !== null && ` / ${xp.target}`} опыта</>}
          </p>
        </div>
      </section>
    </dialog>
  )
}
