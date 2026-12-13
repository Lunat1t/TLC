"use client"

import dynamic from "next/dynamic"
import { useState } from "react"
import { KNOWLEDGE_VISUAL_ALT, knowledgeVisualSrc, type KnowledgeVisual } from "@/lib/knowledge-visual"
import "./knowledge-visual-view.css"

const GearsScene = dynamic(() => import("./ldraw-scene").then((m) => m.GearsScene), { ssr: false })
const WheelScene = dynamic(() => import("./ldraw-scene").then((m) => m.WheelScene), { ssr: false })

/** Картинка с ползунком: двигаешь, рисунок перерисовывается. */
function Slider({ visual, label, min, max, step, value, unit, build }: {
  visual: KnowledgeVisual
  label: string
  min: number
  max: number
  step: number
  value: number
  unit: string
  build: (v: number) => KnowledgeVisual
}) {
  const [v, setV] = useState(value)
  const current = build(v)
  return (
    <figure className="kv">
      <img className="kv-img" src={knowledgeVisualSrc(current)} alt={KNOWLEDGE_VISUAL_ALT[visual.kind]} />
      <div className="kv-row">
        <label htmlFor={`kv-${visual.kind}`}>{label}</label>
        <input id={`kv-${visual.kind}`} type="range" min={min} max={max} step={step} value={v} onChange={(e) => setV(Number(e.target.value))} />
        <b>{v} {unit}</b>
      </div>
    </figure>
  )
}

/** Рисунок к вопросу: детали из LDraw в 3D, ползунки там, где есть что менять, остальное — простая картинка. */
export function KnowledgeVisualView({ visual }: { visual: KnowledgeVisual }) {
  switch (visual.kind) {
    case "gears":
      return <GearsScene a={visual.a} b={visual.b} />
    case "wheel":
      return <WheelScene size={visual.size} />
    case "distance":
      return <Slider visual={visual} label="Расстояние до стены" min={2} max={60} step={1} value={visual.cm} unit="см" build={(cm) => ({ kind: "distance", cm })} />
    case "line":
      return <Slider visual={visual} label="Робот сдвинут" min={-40} max={40} step={4} value={visual.offset} unit="" build={(offset) => ({ kind: "line", offset })} />
    case "lever":
      return <Slider visual={visual} label="Груз" min={1} max={20} step={1} value={visual.weight} unit="" build={(weight) => ({ ...visual, weight })} />
    default:
      return <img className="kv-img" src={knowledgeVisualSrc(visual)} alt={KNOWLEDGE_VISUAL_ALT[visual.kind]} />
  }
}
