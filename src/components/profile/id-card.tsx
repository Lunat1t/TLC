"use client"

import { useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react"
import { Check, Lightbulb, Palette, Pencil, Trash2, X } from "lucide-react"
import { RankIcon } from "@/components/roadmap/rank-icon"
import { SkillMark } from "@/components/roadmap/skill-mark"
import { NICKNAME_MAX_LENGTH } from "@/lib/account-credentials"
import type { HudProgress } from "@/lib/hud-progress"
import { CARD_COLORS, cardColorRank, type CardColorId } from "@/lib/id-card-colors"
import { SKILL_LEVEL_STEP } from "@/lib/roadmap"
import { rankNames } from "@/lib/student-level"
import { useCardEdit, type CardEdit } from "./use-card-edit"
import type { IdCardEditor } from "./use-id-card-editor"
import "./id-card.css"

export type IdCardData = {
  nickname: string
  roleLabel: string
  color: string
  photo: string | null
  /** Ранг и очки есть только у ученика; у учителя карта без них. */
  progress: HudProgress | null
  /** Готовый цвет карты; «rank» красит по рангу ученика. */
  cardColor: CardColorId
}

/** Цвета шапки карты и полоски мини-карты: из палитры рангов или нейтральные, если ранга нет. */
export const cardTint = (data: Pick<IdCardData, "cardColor" | "progress">): CSSProperties => {
  const rank = cardColorRank(data.cardColor, data.progress ? data.progress.rank : null)
  return {
    "--tint": rank === null ? "var(--idc-panel)" : `var(--rank-${rank}-light)`,
    "--tint-strong": rank === null ? "var(--idc-track)" : `var(--rank-${rank})`,
  } as CSSProperties
}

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
    <span className="idc-mini" style={cardTint(data)}>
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

/** Маленькая круглая кнопка-значок, встроенная в карту. */
function Icon({ label, onClick, disabled, children, className = "" }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode; className?: string }) {
  return (
    <button type="button" className={`idc-icon ${className}`} aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  )
}

function Swatches({ data, edit }: { data: IdCardData; edit: CardEdit }) {
  const studentRank = data.progress ? data.progress.rank : null
  return (
    <div className="idc-swatches" role="group" aria-label="Цвет карты">
      {CARD_COLORS.map((color) => {
        const rank = cardColorRank(color.id, studentRank)
        return (
          <button
            key={color.id}
            type="button"
            className="idc-swatch"
            aria-label={color.label}
            title={color.label}
            aria-pressed={data.cardColor === color.id}
            disabled={edit.busy}
            style={{ background: rank === null ? "var(--idc-panel)" : `var(--rank-${rank}-light)` }}
            onClick={() => edit.setColor(color.id)}
          >
            {color.id === "rank" && studentRank !== null && <RankIcon index={studentRank} size={20} />}
          </button>
        )
      })}
    </div>
  )
}

function Front({ data, edit }: { data: IdCardData; edit: CardEdit | null }) {
  const p = data.progress
  return (
    <div className="idc-face idc-front" style={cardTint(data)}>
      <span className="idc-hole" aria-hidden="true" />
      <div className="idc-head">
        {edit && edit.colorsOpen ? <Swatches data={data} edit={edit} /> : "Brick Studio"}
        {edit && (
          <Icon label={edit.colorsOpen ? "Закрыть выбор цвета" : "Цвет карты"} className="idc-head-icon" onClick={edit.toggleColors}>
            {edit.colorsOpen ? <X size={16} aria-hidden="true" /> : <Palette size={16} aria-hidden="true" />}
          </Icon>
        )}
      </div>

      <div className="idc-avatar-wrap">
        <CardAvatar data={data} size={124} />
        {edit && (
          <>
            <Icon label="Сменить аватарку" className="idc-corner" disabled={edit.busy} onClick={edit.openPicker}><Pencil size={16} aria-hidden="true" /></Icon>
            {data.photo && <Icon label="Убрать фото" className="idc-corner-left" disabled={edit.busy} onClick={edit.removePhoto}><Trash2 size={16} aria-hidden="true" /></Icon>}
          </>
        )}
      </div>

      <div className="idc-text">
        {edit && edit.nameOpen ? (
          <form className="idc-name-edit" onSubmit={(e) => { e.preventDefault(); edit.saveName() }}>
            <input
              aria-label="Имя"
              value={edit.name}
              maxLength={NICKNAME_MAX_LENGTH}
              autoComplete="off"
              autoFocus
              onChange={(e) => edit.setName(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), edit.cancelName())}
            />
            <Icon label="Сохранить имя" disabled={edit.busy || !edit.name.trim()} onClick={edit.saveName}><Check size={16} aria-hidden="true" /></Icon>
            <Icon label="Отмена" onClick={edit.cancelName}><X size={16} aria-hidden="true" /></Icon>
          </form>
        ) : (
          <div className="idc-name-row">
            <h2>{data.nickname}</h2>
            {edit && <Icon label="Изменить имя" onClick={edit.openName}><Pencil size={16} aria-hidden="true" /></Icon>}
          </div>
        )}
        {p ? (
          <>
            <p className="idc-rank"><RankIcon index={p.rank} size={32} />{rankNames[p.rank]}</p>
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
            <SkillRow icon={<Lightbulb size={26} strokeWidth={2.5} style={{ color: "var(--rank-4-ink)" }} aria-hidden="true" />} label="Знание" points={p.knowledge} />
            <SkillRow icon={<SkillMark id="mechanics" size={26} />} label="Механика" points={p.skills.mechanics} />
            <SkillRow icon={<SkillMark id="logic" size={26} />} label="Логика" points={p.skills.logic} />
            <SkillRow icon={<SkillMark id="creativity" size={26} />} label="Творчество" points={p.skills.creativity} />
          </ul>
          <p className="idc-total">Всего очков: <b>{p.points}</b></p>
        </>
      ) : (
        <p className="idc-muted idc-note">Очки и навыки считаются у учеников.</p>
      )}
    </div>
  )
}

/**
 * Карта 2.5D: толщина краем, переворот по нажатию на карту, лёгкий наклон за мышью.
 * С `editor` на лице карты появляются маленькие значки правки: у аватарки, у имени и цвет в шапке.
 */
export function IdCard({ data, editor }: { data: IdCardData; editor?: IdCardEditor }) {
  const [flipped, setFlipped] = useState(false)
  const [tilt, setTilt] = useState({ x: 0, y: 0 })
  const edit = useCardEdit(data.nickname, editor)
  const editing = editor ? edit : null

  const onMove = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse") return
    const box = e.currentTarget.getBoundingClientRect()
    setTilt({ x: -((e.clientY - box.top) / box.height - 0.5) * 10, y: ((e.clientX - box.left) / box.width - 0.5) * 10 })
  }
  // Переворот только по самой карте: значки и поле имени работают отдельно.
  const flip = (e: MouseEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest("button, input, form")) return
    setFlipped((v) => !v)
  }
  const flipKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault()
      setFlipped((v) => !v)
    }
  }

  return (
    <div className="idc-wrap">
      <div
        className="idc"
        role="group"
        tabIndex={0}
        aria-label={flipped ? "ID-карта, обратная сторона. Нажмите, чтобы перевернуть" : "ID-карта, лицевая сторона. Нажмите, чтобы перевернуть"}
        onClick={flip}
        onKeyDown={flipKey}
        onPointerMove={onMove}
        onPointerLeave={() => setTilt({ x: 0, y: 0 })}
      >
        <span className="idc-tilt" style={{ transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)` }}>
          <span className="idc-flip" style={{ transform: `rotateY(${flipped ? 180 : 0}deg)` }}>
            <Front data={data} edit={editing} />
            <Back data={data} />
          </span>
        </span>
      </div>
      {editing && (
        <p className={`idc-msg${editing.message?.error ? " is-error" : ""}`} role="status" aria-live="polite">{editing.message?.text}</p>
      )}
      {editing?.fileInput}
    </div>
  )
}
