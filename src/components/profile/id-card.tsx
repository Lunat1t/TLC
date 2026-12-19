"use client"

import { useState, type CSSProperties, type PointerEvent, type ReactNode } from "react"
import { Lightbulb } from "lucide-react"
import { RankIcon } from "@/components/roadmap/rank-icon"
import { SkillMark } from "@/components/roadmap/skill-mark"
import type { HudProgress } from "@/lib/hud-progress"
import { SKILL_LEVEL_STEP } from "@/lib/roadmap"
import { rankNames } from "@/lib/student-level"
import "./id-card.css"

export type IdCardData = {
  nickname: string
  roleLabel: string
  color: string
  photo: string | null
  /** Ранг и очки есть только у ученика; у учителя карта без них. */
  progress: HudProgress | null
}

const tint = (data: IdCardData): CSSProperties =>
  ({
    "--tint": data.progress ? `var(--rank-${data.progress.rank}-light)` : "var(--idc-panel)",
    "--tint-strong": data.progress ? `var(--rank-${data.progress.rank})` : "var(--idc-track)",
  }) as CSSProperties

export function CardAvatar({ data, size }: { data: IdCardData; size: number }) {
  const initial = data.nickname.trim().slice(0, 1).toUpperCase() || "B"
  return (
    <span className="idc-avatar" style={{ width: size, height: size, fontSize: size * 0.46, background: data.photo ? undefined : data.color }} aria-hidden="true">
      {data.photo ? <img src={data.photo} alt="" /> : initial}
    </span>
  )
}

/** Мини-версия карты для угла экрана: тот же цвет звания, аватар, имя и звание. */
export function MiniCard({ data }: { data: IdCardData }) {
  const subtitle = data.progress ? rankNames[data.progress.rank] : data.roleLabel
  return (
    <span className="idc-mini" style={tint(data)}>
      <span className="idc-mini-strip" aria-hidden="true" />
      <CardAvatar data={data} size={48} />
      <span className="idc-mini-meta">
        <strong>{data.nickname}</strong>
        <small>{subtitle}</small>
      </span>
      {data.progress && <RankIcon index={data.progress.rank} size={28} />}
    </span>
  )
}

function Bar({ value, label = "Очки до следующего ранга" }: { value: number; label?: string }) {
  return (
    <span className="idc-bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
      <i style={{ width: `${Math.round(value * 100)}%` }} />
    </span>
  )
}

function Front({ data }: { data: IdCardData }) {
  const p = data.progress
  return (
    <div className="idc-face idc-front" style={tint(data)}>
      <span className="idc-hole" aria-hidden="true" />
      <div className="idc-head">Brick Studio</div>
      <CardAvatar data={data} size={96} />
      <div className="idc-text">
        <h2>{data.nickname}</h2>
        {p ? (
          <>
            <p className="idc-rank"><RankIcon index={p.rank} size={28} />{rankNames[p.rank]}</p>
            <Bar value={p.fill} />
            <p className="idc-muted">{p.points}{p.nextThreshold !== null && ` из ${p.nextThreshold}`} очков</p>
          </>
        ) : (
          <p className="idc-rank">{data.roleLabel}</p>
        )}
      </div>
    </div>
  )
}

/** Шкала навыка: заполнение внутри текущей ступени. Названия ступеней добавим позже. */
function SkillRow({ icon, label, points }: { icon: ReactNode; label: string; points: number }) {
  const fill = (points % SKILL_LEVEL_STEP) / SKILL_LEVEL_STEP
  return (
    <li>
      {icon}
      <span className="idc-skill-name">{label}</span>
      <Bar value={fill} label={`${label}: ${points} очков`} />
      <b>{points}</b>
    </li>
  )
}

function Back({ data }: { data: IdCardData }) {
  const p = data.progress
  return (
    <div className="idc-face idc-back">
      {p ? (
        <>
          <ul className="idc-skills">
            <SkillRow icon={<Lightbulb size={22} strokeWidth={2.5} style={{ color: "var(--rank-4-ink)" }} aria-hidden="true" />} label="Знание" points={p.knowledge} />
            <SkillRow icon={<SkillMark id="mechanics" size={22} />} label="Механика" points={p.skills.mechanics} />
            <SkillRow icon={<SkillMark id="logic" size={22} />} label="Логика" points={p.skills.logic} />
            <SkillRow icon={<SkillMark id="creativity" size={22} />} label="Творчество" points={p.skills.creativity} />
          </ul>
          <p className="idc-total">Всего очков: <b>{p.points}</b></p>
        </>
      ) : (
        <p className="idc-muted idc-note">Очки и навыки считаются у учеников.</p>
      )}
    </div>
  )
}

/** Карта 2.5D: толщина краем, переворот по нажатию, лёгкий наклон за мышью. */
export function IdCard({ data }: { data: IdCardData }) {
  const [flipped, setFlipped] = useState(false)
  const [tilt, setTilt] = useState({ x: 0, y: 0 })

  const onMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType !== "mouse") return
    const box = e.currentTarget.getBoundingClientRect()
    setTilt({ x: -((e.clientY - box.top) / box.height - 0.5) * 12, y: ((e.clientX - box.left) / box.width - 0.5) * 12 })
  }

  return (
    <div className="idc-wrap">
      <button
        type="button"
        className="idc"
        aria-pressed={flipped}
        aria-label={flipped ? "Показать лицевую сторону" : "Показать обратную сторону"}
        onClick={() => setFlipped((v) => !v)}
        onPointerMove={onMove}
        onPointerLeave={() => setTilt({ x: 0, y: 0 })}
      >
        <span className="idc-tilt" style={{ transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)` }}>
          <span className="idc-flip" style={{ transform: `rotateY(${flipped ? 180 : 0}deg)` }}>
            <Front data={data} />
            <Back data={data} />
          </span>
        </span>
      </button>
    </div>
  )
}
