import { NextResponse } from "next/server"
import { errorResponse, InstructionError, noStoreHeaders, verifiedUser } from "@/lib/instructions/access"
import { buildQrPayload } from "@/lib/qr-login"

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_STUDENTS = 60

interface IssuedRow {
  out_student_id: string
  out_login: string
  out_nickname: string
  out_password: string
}

/**
 * Выдаёт ученикам карточки для QR-входа. Новый пароль каждому ставит функция базы
 * `tlc_issue_student_qr` (она сама проверяет, что это ученики вызывающего), здесь только
 * собираются коды. Старый пароль перестаёт работать. Пароли нигде не сохраняются и в журнал не пишутся.
 */
export async function POST(request: Request) {
  try {
    const { client } = await verifiedUser()
    const body = (await request.json().catch(() => null)) as { studentIds?: unknown } | null
    const ids = Array.isArray(body?.studentIds) ? [...new Set(body.studentIds.map(String))] : []
    if (ids.length === 0 || ids.length > MAX_STUDENTS || !ids.every((id) => UUID_PATTERN.test(id))) {
      throw new InstructionError(400, "invalid_students", `Выберите от 1 до ${MAX_STUDENTS} учеников.`)
    }

    const { data, error } = await client.rpc("tlc_issue_student_qr", { p_student_ids: ids })
    if (error) {
      const code = String((error as { code?: unknown }).code ?? "")
      const message = String(error.message ?? "")
      if (code === "42883" || code === "PGRST202") {
        throw new InstructionError(503, "migration_pending", "QR-вход пока настраивается.")
      }
      if (code === "42501") throw new InstructionError(403, "forbidden", "Нет доступа к этим ученикам.")
      if (message.includes("unsupported_login")) {
        throw new InstructionError(422, "unsupported_login", "У одного из учеников логин не подходит для QR-кода.")
      }
      if (message.includes("student_not_found")) {
        throw new InstructionError(404, "student_not_found", "Не удалось найти учеников.")
      }
      throw new InstructionError(502, "issue_failed", "Не удалось выдать код. Повторите позже.")
    }

    const rows = (Array.isArray(data) ? data : []) as IssuedRow[]
    if (rows.length !== ids.length) {
      throw new InstructionError(502, "issue_failed", "Не удалось выдать код. Повторите позже.")
    }
    const cards = rows.map((row) => ({
      studentId: row.out_student_id,
      nickname: row.out_nickname,
      login: row.out_login,
      payload: buildQrPayload({ login: row.out_login, password: row.out_password }),
    }))

    return NextResponse.json({ cards }, { headers: noStoreHeaders() })
  } catch (error) {
    return errorResponse(error)
  }
}
