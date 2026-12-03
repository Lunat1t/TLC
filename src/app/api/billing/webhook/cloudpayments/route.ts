import { NextResponse } from "next/server"
import {
  checkInvoiceForPayment,
  parseCloudPaymentsWebhook,
  peekCloudPaymentsKind,
  verifyCloudPaymentsHmac,
  type InvoiceRow,
} from "@/lib/billing/cloudpayments"
import { BillingAdminConfigError, createAdminClient } from "@/utils/supabase/admin"

export const runtime = "nodejs"

// Коды ответа CloudPayments: 0 — принять; для Check 10/11/12/13 — отказать до списания денег.
const ok = () => NextResponse.json({ code: 0 })
const reject = (code: number, message: string) => NextResponse.json({ code, message })
// Ответ не 200 — CloudPayments повторит уведомление позже. Только для временных сбоев.
const retryLater = (message: string) => NextResponse.json({ code: 13, message }, { status: 503 })

export async function POST(request: Request) {
  const apiSecret = process.env.CLOUDPAYMENTS_API_SECRET?.trim()
  if (!apiSecret) return retryLater("billing_unconfigured")

  let admin
  try {
    admin = createAdminClient()
  } catch (err) {
    return retryLater(err instanceof BillingAdminConfigError ? "billing_unconfigured" : "internal_error")
  }

  const rawBody = await request.text()
  const hmacHeader = request.headers.get("content-hmac") ?? request.headers.get("x-content-hmac")
  if (!verifyCloudPaymentsHmac(rawBody, hmacHeader, apiSecret)) {
    return NextResponse.json({ code: 13, message: "invalid_signature" }, { status: 403 })
  }

  const explicitKind = new URL(request.url).searchParams.get("type")
  let kind
  try {
    kind = peekCloudPaymentsKind(rawBody, explicitKind)
  } catch {
    return NextResponse.json({ code: 13, message: "invalid_payload" }, { status: 400 })
  }
  // Авторизация без списания и состояние подписки CloudPayments доступ не меняют.
  if (kind === "pending" || kind === "recurrent") return ok()

  let parsed
  try {
    parsed = parseCloudPaymentsWebhook(rawBody, { explicitKind })
  } catch (err) {
    const reason = err instanceof Error ? err.message : "invalid_payload"
    if (kind === "check") return reject(reason === "amount_mismatch" ? 12 : reason === "account_mismatch" ? 11 : 13, reason)
    if (kind === "pay") {
      // Деньги уже списаны, а платёж не наш или подменён: повтор не поможет, нужен ручной возврат.
      console.error("CloudPayments pay rejected", reason)
      return ok()
    }
    return NextResponse.json({ code: 13, message: "invalid_payload" }, { status: 400 })
  }

  if (parsed.eventType === "check" || parsed.eventType === "pay") {
    let invoice: InvoiceRow | null = null
    if (parsed.invoiceId) {
      const { data, error } = await admin.rpc("tlc_billing_invoice", { p_invoice_id: parsed.invoiceId })
      if (error) return retryLater("invoice_unavailable")
      invoice = (data ?? null) as InvoiceRow | null
    }
    const verdict = checkInvoiceForPayment(invoice, parsed)

    if (parsed.eventType === "check") {
      return verdict.ok ? ok() : reject(verdict.code, verdict.reason)
    }

    // Pay: счёт уже оплачен или просрочен — всё равно применяем, если он настоящий и сумма верна:
    // деньги списаны, отказ лишит человека оплаченного доступа.
    if (!verdict.ok && verdict.reason !== "invoice_paid" && verdict.reason !== "invoice_expired") {
      console.error("CloudPayments pay without valid invoice", verdict.reason, parsed.eventId)
      return ok()
    }
    const { error } = await admin.rpc("tlc_billing_apply_invoice_payment", {
      p_invoice_id: parsed.invoiceId,
      p_event_id: parsed.eventId,
      p_payload: parsed.rawPayload,
      p_external_id: parsed.externalId,
      p_amount_kzt: parsed.amountKzt,
      p_period_end: parsed.periodEnd,
    })
    if (error) {
      if (error.code === "42501" || error.code === "P0002" || error.code === "22023") {
        console.error("CloudPayments pay not applied", error.message, parsed.eventId)
        return ok()
      }
      return retryLater("apply_failed")
    }
    return ok()
  }

  const { error } = await admin.rpc("tlc_billing_apply_event", {
    p_provider: "cloudpayments_kz",
    p_event_id: parsed.eventId,
    p_event_type: parsed.eventType,
    p_payload: parsed.rawPayload,
    p_user_id: parsed.userId,
    p_plan: parsed.plan,
    p_status: parsed.status,
    p_external_id: parsed.externalId,
    p_amount_kzt: parsed.amountKzt,
    p_period_end: parsed.periodEnd,
    p_org_name: parsed.orgName,
  })
  if (error) return retryLater("apply_failed")
  return ok()
}
