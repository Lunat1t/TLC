import { NextResponse } from "next/server"
import { BillingAdminConfigError, createAdminClient } from "@/utils/supabase/admin"
import { errorResponse, InstructionError, noStoreHeaders, verifiedUser } from "@/lib/instructions/access"
import { buildQrPayload } from "@/lib/qr-login"
import { generateQrPassword } from "@/lib/qr-login-server"

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_STUDENTS = 60

/**
 * Выдаёт ученикам карточки для QR-входа: каждому ставится новый пароль и возвращается код.
 * Старый пароль перестаёт работать. Пароли нигде не сохраняются и в журнал не пишутся.
 */
export async function POST(request: Request) {
  try {
    const { client } = await verifiedUser()
    const body = (await request.json().catch(() => null)) as { studentIds?: unknown } | null
    const ids = Array.isArray(body?.studentIds) ? [...new Set(body.studentIds.map(String))] : []
    if (ids.length === 0 || ids.length > MAX_STUDENTS || !ids.every((id) => UUID_PATTERN.test(id))) {
      throw new InstructionError(400, "invalid_students", `Выберите от 1 до ${MAX_STUDENTS} учеников.`)
    }

    const { data: allowed, error: allowError } = await client.rpc("tlc_can_teach_students", { p_student_ids: ids })
    if (allowError) {
      const code = String((allowError as { code?: unknown }).code ?? "")
      if (code === "42883" || code === "PGRST202") {
        throw new InstructionError(503, "migration_pending", "QR-вход пока настраивается.")
      }
      throw new InstructionError(403, "forbidden", "Нет доступа к этим ученикам.")
    }
    if (allowed !== true) throw new InstructionError(403, "forbidden", "Нет доступа к этим ученикам.")

    let admin: ReturnType<typeof createAdminClient>
    try {
      admin = createAdminClient()
    } catch (error) {
      if (error instanceof BillingAdminConfigError) {
        throw new InstructionError(503, "unconfigured", "QR-вход пока не настроен на сервере.")
      }
      throw error
    }

    const { data: profiles, error: profileError } = await admin.from("profiles").select("id, login, nickname").in("id", ids)
    if (profileError || !profiles || profiles.length !== ids.length) {
      throw new InstructionError(404, "student_not_found", "Не удалось найти учеников.")
    }

    // Логин проверяем до смены паролей: иначе часть учеников осталась бы с новым паролем без карточки.
    for (const profile of profiles) {
      try {
        buildQrPayload({ login: String(profile.login), password: generateQrPassword() })
      } catch {
        throw new InstructionError(422, "unsupported_login", `У ученика ${String(profile.nickname ?? profile.login)} логин не подходит для QR-кода.`)
      }
    }

    const cards: { studentId: string; nickname: string; login: string; payload: string }[] = []
    for (const profile of profiles) {
      const password = generateQrPassword()
      const { error } = await admin.auth.admin.updateUserById(profile.id, { password })
      if (error) throw new InstructionError(502, "update_failed", "Не удалось выдать код. Повторите позже.")
      cards.push({
        studentId: profile.id,
        nickname: String(profile.nickname ?? profile.login),
        login: String(profile.login),
        payload: buildQrPayload({ login: String(profile.login), password }),
      })
    }

    return NextResponse.json({ cards }, { headers: noStoreHeaders() })
  } catch (error) {
    return errorResponse(error)
  }
}
