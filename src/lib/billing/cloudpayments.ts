import crypto from "node:crypto"
import { canRolePurchasePlan, getPlanById, type PlanId } from "./plans.ts"

export type CloudPaymentsEventKind = "check" | "pay" | "recurrent" | "fail" | "cancel"

/**
 * Что делать с уведомлением, если не применять его к подписке:
 * - "pending" — платёж только авторизован (двухстадийная оплата), деньги ещё не списаны;
 * - "recurrent" — уведомление о состоянии подписки CloudPayments: автопродлений мы не продаём,
 *   в нём нет нашего тарифа, поэтому его только подтверждаем.
 */
export type CloudPaymentsNoticeKind = CloudPaymentsEventKind | "pending"

export interface ParsedCloudPaymentsWebhook {
  eventId: string
  eventType: CloudPaymentsEventKind
  externalId: string
  /** Номер счёта, который выписал /api/billing/checkout. */
  invoiceId: string | null
  userId: string
  plan: PlanId
  amountKzt: number
  status: "active" | "past_due" | "canceled"
  periodEnd: string | null
  orgName: string | null
  rawPayload: Record<string, unknown>
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function verifyCloudPaymentsHmac(
  rawBody: string,
  headerValue: string | null | undefined,
  apiSecret: string | null | undefined
): boolean {
  if (!rawBody || !headerValue || !apiSecret) return false
  const expectedBase64 = crypto
    .createHmac("sha256", apiSecret)
    .update(rawBody, "utf8")
    .digest("base64")
  const provided = headerValue.trim()
  const a = Buffer.from(expectedBase64, "utf8")
  const b = Buffer.from(provided, "utf8")
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

function decodeBody(rawBody: string): Record<string, unknown> {
  const trimmed = rawBody.trim()
  if (trimmed.startsWith("{")) {
    const parsed = JSON.parse(trimmed)
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
    throw new Error("invalid_webhook_json")
  }
  const params = new URLSearchParams(rawBody)
  const out: Record<string, unknown> = {}
  for (const [k, v] of params.entries()) {
    out[k] = v
  }
  return out
}

function extractCustomData(payload: Record<string, unknown>): Record<string, unknown> {
  const raw = payload.Data ?? payload.JsonData ?? payload.data ?? payload.jsonData
  if (!raw) return {}
  if (typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>
  }
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>
      }
    } catch {
      return {}
    }
  }
  return {}
}

const CANCEL_STATUSES = new Set(["cancelled", "canceled", "refunded", "voided"])
const FAIL_STATUSES = new Set(["declined", "rejected", "expired", "pastdue", "past_due"])

/**
 * Вид уведомления. Надёжнее всего — параметр ?type= в адресе, который задаётся для каждого
 * уведомления в кабинете CloudPayments; без него вид угадывается по Status и OperationType.
 * Доступ выдаёт только завершённый платёж: Status "Completed" или явный ?type=pay без Status.
 */
export function resolveEventKind(
  payload: Record<string, unknown>,
  explicitKind?: string | null
): CloudPaymentsNoticeKind {
  const explicit = String(explicitKind || "").trim().toLowerCase()
  const status = String(payload.Status || "").trim().toLowerCase()
  const operation = String(payload.OperationType || payload.EventType || "").trim().toLowerCase()

  if (explicit === "check") return "check"
  if (explicit === "recurrent") return "recurrent"
  if (explicit === "fail") return "fail"
  if (explicit === "cancel" || explicit === "refund") return "cancel"
  if (explicit === "pay" || explicit === "confirm") {
    if (status === "authorized") return "pending"
    if (CANCEL_STATUSES.has(status)) return "cancel"
    if (FAIL_STATUSES.has(status)) return "fail"
    return "pay"
  }

  if (operation.includes("refund") || CANCEL_STATUSES.has(status)) return "cancel"
  if (FAIL_STATUSES.has(status)) return "fail"
  if (status === "authorized") return "pending"
  // Уведомление Recurrent описывает подписку: у него есть Id подписки, но нет TransactionId.
  if (!payload.TransactionId && (payload.SubscriptionId || status === "active")) return "recurrent"
  return "pay"
}

/** Вид уведомления без полного разбора: для pending и recurrent в теле может не быть тарифа. */
export function peekCloudPaymentsKind(rawBody: string, explicitKind?: string | null): CloudPaymentsNoticeKind {
  return resolveEventKind(decodeBody(rawBody), explicitKind)
}

export function parseCloudPaymentsWebhook(
  rawBody: string,
  options: { explicitKind?: string | null; now?: Date } = {}
): ParsedCloudPaymentsWebhook {
  const payload = decodeBody(rawBody)
  const data = extractCustomData(payload)

  const kind = resolveEventKind(payload, options.explicitKind)
  if (kind === "pending" || kind === "recurrent") {
    throw new Error("not_applicable")
  }
  const eventType: CloudPaymentsEventKind = kind
  const currency = String(payload.Currency || "").trim().toUpperCase()
  if (currency && currency !== "KZT") {
    throw new Error("unsupported_currency")
  }
  if ((eventType === "check" || eventType === "pay") && currency !== "KZT") {
    throw new Error("unsupported_currency")
  }

  const planCandidate = data.plan ?? data.planId ?? payload.PlanId
  const plan = getPlanById(planCandidate)
  if (!plan) {
    throw new Error("unknown_plan")
  }

  const dataUser = String(data.userId ?? "").trim()
  const accountUser = String(payload.AccountId ?? "").trim()
  const userCandidate = dataUser || accountUser
  if (!UUID_PATTERN.test(userCandidate)) {
    throw new Error("invalid_user_id")
  }
  // Оба поля приходят из браузера; расхождение — явная подмена. Права всё равно сверяются со счётом.
  if (dataUser && accountUser && dataUser.toLowerCase() !== accountUser.toLowerCase()) {
    throw new Error("account_mismatch")
  }

  const hasAmount = payload.Amount !== undefined && payload.Amount !== null && String(payload.Amount).trim() !== ""
  const rawAmount = hasAmount ? Number(payload.Amount) : plan.amountKzt
  if (!Number.isFinite(rawAmount)) {
    throw new Error("invalid_amount")
  }
  const amountKzt = Math.round(rawAmount)

  if (eventType === "check" || eventType === "pay") {
    if (!hasAmount || amountKzt !== plan.amountKzt) {
      throw new Error("amount_mismatch")
    }
  }

  const transactionId = String(payload.TransactionId ?? payload.Id ?? "").trim()
  const subscriptionId = String(payload.SubscriptionId ?? "").trim()
  const baseEventId = transactionId || subscriptionId
  if (!baseEventId) {
    throw new Error("missing_event_id")
  }

  const status: "active" | "past_due" | "canceled" =
    eventType === "cancel" ? "canceled" : eventType === "fail" ? "past_due" : "active"

  const now = options.now ?? new Date()
  const nextMonth = new Date(now.getTime() + 31 * 24 * 60 * 60 * 1000)
  const periodEnd =
    status === "active"
      ? nextMonth.toISOString()
      : typeof payload.NextTransactionDateIso === "string"
        ? payload.NextTransactionDateIso
        : null

  const orgNameRaw = typeof data.orgName === "string" ? data.orgName.trim() : ""
  const orgName = orgNameRaw ? orgNameRaw.slice(0, 120) : null

  return {
    eventId: `${eventType}:${baseEventId}`,
    eventType,
    externalId: subscriptionId || transactionId,
    invoiceId: String(payload.InvoiceId ?? "").trim() || null,
    userId: userCandidate,
    plan: plan.id,
    amountKzt,
    status,
    periodEnd,
    orgName,
    rawPayload: payload,
  }
}

/** Счёт из tlc_billing_invoice(). */
export interface InvoiceRow {
  user_id: string
  plan: string
  amount_kzt: number
  expired: boolean
  paid: boolean
  role: string | null
}

export type InvoiceVerdict =
  | { ok: true }
  | { ok: false; code: 10 | 11 | 12 | 13 | 20; reason: string }

/**
 * Можно ли принять платёж по счёту. Коды — ответы CloudPayments на уведомление Check:
 * 10 — неверный номер заказа, 11 — неверный AccountId, 12 — неверная сумма,
 * 13 — платёж не может быть принят, 20 — заказ просрочен.
 */
export function checkInvoiceForPayment(
  invoice: InvoiceRow | null,
  parsed: Pick<ParsedCloudPaymentsWebhook, "userId" | "plan" | "amountKzt">
): InvoiceVerdict {
  if (!invoice) return { ok: false, code: 10, reason: "invoice_not_found" }
  if (invoice.user_id.toLowerCase() !== parsed.userId.toLowerCase()) return { ok: false, code: 11, reason: "invoice_user_mismatch" }
  if (invoice.plan !== parsed.plan) return { ok: false, code: 13, reason: "invoice_plan_mismatch" }
  if (invoice.amount_kzt !== parsed.amountKzt) return { ok: false, code: 12, reason: "invoice_amount_mismatch" }
  const plan = getPlanById(invoice.plan)
  if (!plan || !canRolePurchasePlan(invoice.role, plan).allowed) return { ok: false, code: 13, reason: "role_cannot_buy_plan" }
  if (invoice.paid) return { ok: false, code: 13, reason: "invoice_paid" }
  if (invoice.expired) return { ok: false, code: 20, reason: "invoice_expired" }
  return { ok: true }
}
