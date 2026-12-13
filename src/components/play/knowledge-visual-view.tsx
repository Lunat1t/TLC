"use client"

import dynamic from "next/dynamic"
import { KNOWLEDGE_VISUAL_ALT, knowledgeVisualSrc, type KnowledgeVisual } from "@/lib/knowledge-visual"
import "./knowledge-visual-view.css"

const GearsScene = dynamic(() => import("./ldraw-scene").then((m) => m.GearsScene), { ssr: false })
const WheelScene = dynamic(() => import("./ldraw-scene").then((m) => m.WheelScene), { ssr: false })

/** Рисунок к вопросу: шестерёнки и колесо крутятся (настоящие детали LDraw, вид спереди), остальное — плоская картинка. */
export function KnowledgeVisualView({ visual }: { visual: KnowledgeVisual }) {
  switch (visual.kind) {
    case "gears":
      return <GearsScene a={visual.a} b={visual.b} />
    case "wheel":
      return <WheelScene size={visual.size} />
    default:
      return <img className="kv-img" src={knowledgeVisualSrc(visual)} alt={KNOWLEDGE_VISUAL_ALT[visual.kind]} />
  }
}
