import { notFound } from "next/navigation"
import { KitStub } from "@/components/home/kit-stub"
import { isKit, kitInfo } from "@/lib/kits"

// Урок набора, у которого пока нет уроков: заглушка. SPIKE и EV3 открывают колоду на /play.
export default async function KitLessonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!isKit(id) || kitInfo(id).ready) notFound()
  return <KitStub kit={id} what="Урок" />
}
