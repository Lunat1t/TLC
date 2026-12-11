import { NextResponse } from "next/server"
import { revalidateTag } from "next/cache"
import { errorResponse, InstructionError, noStoreHeaders, requireInstructionPublisher } from "@/lib/instructions/access"
import { parseTopicChange } from "@/lib/instructions/topic-edit"

export const runtime = "nodejs"

/** Меняет теги сразу у нескольких карточек: `{ ids, add, remove }`. Переименование — это add нового и remove старого. */
export async function POST(request: Request) {
  try {
    const { client } = await requireInstructionPublisher()
    let change
    try { change = parseTopicChange(await request.json()) }
    catch (cause) { throw new InstructionError(400, "invalid_topics", cause instanceof Error ? cause.message : "Проверьте теги.") }
    const { data, error } = await client.rpc("change_instruction_topics_admin", { p_ids: change.ids, p_add: change.add, p_remove: change.remove })
    if (error?.code === "23514") throw new InstructionError(409, "too_many_topics", "У одной из карточек получится больше 12 тегов. Уберите лишние и повторите.")
    if (error?.code === "42501") throw new InstructionError(403, "forbidden", "Менять теги могут учителя с тарифом Pro.")
    if (error) throw new InstructionError(503, "update_failed", "Не удалось сохранить теги.")
    revalidateTag("instruction-catalog")
    return NextResponse.json({ changed: typeof data === "number" ? data : change.ids.length }, { headers: noStoreHeaders() })
  } catch (error) { return errorResponse(error) }
}
