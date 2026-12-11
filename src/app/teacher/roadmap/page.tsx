import { redirect } from "next/navigation"

// Редактор карты влился в раздел «Инструкции»: ранг ставится прямо в списке инструкций.
export default async function TeacherRoadmapPage({ searchParams }: { searchParams: Promise<{ kit?: string }> }) {
  const { kit } = await searchParams
  redirect(kit === "spike" || kit === "ev3" ? `/teacher/instructions?kit=${kit}` : "/teacher/instructions")
}
