import { Code2, Cog, Star } from "lucide-react"

export const SKILL_MARKS = {
  mechanics: { icon: Cog, color: "#b35300" },
  logic: { icon: Code2, color: "#1c6c8c" },
  creativity: { icon: Star, color: "#c92a6d" },
} as const

export function SkillMark({ id, size = 16 }: { id: keyof typeof SKILL_MARKS; size?: number }) {
  const { icon: Icon, color } = SKILL_MARKS[id]
  return <Icon size={size} strokeWidth={2.5} style={{ color }} aria-hidden="true" />
}
