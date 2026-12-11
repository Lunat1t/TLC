import { NextResponse } from "next/server"
import { errorResponse, InstructionError, noStoreHeaders, requireInstructionPublisher } from "@/lib/instructions/access"

export const runtime = "nodejs"

/** Все опубликованные карточки для раздела «Инструкции» учителя: новые первыми, без постраничной загрузки. */
export async function GET() {
  try {
    const { client } = await requireInstructionPublisher()
    const { data, error } = await client.from("instructions")
      .select("id,slug,title,summary,kit,topics,cover_asset_id")
      .eq("status", "published").order("published_at", { ascending: false, nullsFirst: false }).order("id").limit(2000)
    if (error) throw new InstructionError(503, "instruction_unavailable", "Не удалось загрузить инструкции.")
    const items = (data || []).map((row) => ({
      id: row.id, slug: row.slug, title: row.title, summary: row.summary || "", kit: row.kit,
      topics: row.topics || [], coverAssetId: row.cover_asset_id, hasPdf: false,
    }))
    return NextResponse.json({ items }, { headers: noStoreHeaders() })
  } catch (error) { return errorResponse(error) }
}
