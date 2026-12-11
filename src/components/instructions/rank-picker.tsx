"use client"

import { Minus, Plus } from "lucide-react"
import { ROADMAP_TIER_NUMERALS } from "@/lib/roadmap"
import { rankNames } from "@/lib/student-level"
import { MAX_REWARD, type Reward } from "./use-rank-placement"

const SKILLS = [
  { key: "mechanics", label: "Механика" },
  { key: "logic", label: "Логика" },
  { key: "creativity", label: "Творчество" },
] as const

/** Ранг одним списком: «Не на карте» или один из восьми. */
export function RankSelect({ rank, onChange }: { rank: number | null; onChange: (rank: number | null) => void }) {
  return <label>Ранг на карте
    <select value={rank ?? ""} onChange={(event) => onChange(event.target.value === "" ? null : Number(event.target.value))}>
      <option value="">Не на карте</option>
      {rankNames.map((name, index) => <option key={name} value={index}>{ROADMAP_TIER_NUMERALS[index]} · {name}</option>)}
    </select>
  </label>
}

/** Награда за сборку: три счётчика в одну строку. */
export function RewardFields({ reward, onChange }: { reward: Reward; onChange: (reward: Reward) => void }) {
  const step = (key: keyof Reward, delta: number) => onChange({ ...reward, [key]: Math.max(0, Math.min(MAX_REWARD, reward[key] + delta)) })
  return <div className="ti-reward" role="group" aria-label="Награда за сборку">
    {SKILLS.map(({ key, label }) => <div key={key}>
      <span>{label}</span>
      <div>
        <button type="button" onClick={() => step(key, -1)} disabled={reward[key] === 0} aria-label={`Меньше: ${label}`}><Minus size={14} aria-hidden="true" /></button>
        <output aria-label={label}>{reward[key]}</output>
        <button type="button" onClick={() => step(key, 1)} disabled={reward[key] === MAX_REWARD} aria-label={`Больше: ${label}`}><Plus size={14} aria-hidden="true" /></button>
      </div>
    </div>)}
  </div>
}
