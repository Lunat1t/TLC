import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import {
  checkInvoiceForPayment,
  parseCloudPaymentsWebhook,
  peekCloudPaymentsKind,
  resolveEventKind,
  type InvoiceRow,
} from "../src/lib/billing/cloudpayments.ts"
import { getSalePlanById } from "../src/lib/billing/plans.ts"

const USER = "11111111-2222-4333-8444-555555555555"
const OTHER = "99999999-2222-4333-8444-555555555555"
const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")

test("only a completed payment counts as pay", () => {
  const kind = (payload: Record<string, unknown>, explicit?: string) => resolveEventKind(payload, explicit)
  assert.equal(kind({ TransactionId: 1, Status: "Completed" }), "pay")
  assert.equal(kind({ TransactionId: 1 }, "pay"), "pay")
  assert.equal(kind({ TransactionId: 1, Status: "Authorized" }), "pending")
  assert.equal(kind({ TransactionId: 1, Status: "Authorized" }, "pay"), "pending")
  for (const status of ["Declined", "Rejected", "Expired", "PastDue"]) {
    assert.equal(kind({ TransactionId: 1, Status: status }), "fail", status)
  }
  assert.equal(kind({ TransactionId: 1, Status: "Cancelled" }), "cancel")
  assert.equal(kind({ TransactionId: 1, OperationType: "Refund" }), "cancel")
  assert.equal(kind({ TransactionId: 1 }, "refund"), "cancel")
  assert.equal(kind({ TransactionId: 1, Status: "Completed" }, "check"), "check")
})

test("CloudPayments subscription notices are recognised, not treated as payments", () => {
  // Форма уведомления Recurrent: Id подписки, Status, без TransactionId и без нашего тарифа.
  for (const status of ["Active", "Rejected", "Expired", "Cancelled"]) {
    const body = JSON.stringify({ Id: "sc_1", AccountId: USER, Amount: 10000, Currency: "KZT", Status: status })
    assert.equal(peekCloudPaymentsKind(body, "recurrent"), "recurrent", status)
  }
  assert.equal(peekCloudPaymentsKind(JSON.stringify({ Id: "sc_1", Status: "Active" })), "recurrent")
  assert.throws(
    () => parseCloudPaymentsWebhook(JSON.stringify({ TransactionId: 5, Status: "Authorized", Amount: 10000, Currency: "KZT" })),
    /not_applicable/
  )
})

test("a payment for someone else's account is rejected and the invoice id is read", () => {
  const base = { TransactionId: 7, Amount: 10000, Currency: "KZT", Status: "Completed", InvoiceId: "bs-x" }
  assert.throws(
    () => parseCloudPaymentsWebhook(JSON.stringify({ ...base, AccountId: USER, Data: { plan: "school_mini", userId: OTHER } })),
    /account_mismatch/
  )
  const parsed = parseCloudPaymentsWebhook(JSON.stringify({ ...base, AccountId: USER, Data: { plan: "school_mini", userId: USER } }))
  assert.equal(parsed.invoiceId, "bs-x")
  assert.equal(parsed.eventType, "pay")
})

test("check rejects a payment that does not match the server invoice", () => {
  const invoice: InvoiceRow = { user_id: USER, plan: "school_mini", amount_kzt: 10000, expired: false, paid: false, role: "teacher" }
  const paid = { userId: USER, plan: "school_mini" as const, amountKzt: 10000 }
  assert.deepEqual(checkInvoiceForPayment(invoice, paid), { ok: true })
  assert.equal(checkInvoiceForPayment(null, paid).ok, false)
  assert.deepEqual(checkInvoiceForPayment(invoice, { ...paid, userId: OTHER }), { ok: false, code: 11, reason: "invoice_user_mismatch" })
  assert.deepEqual(checkInvoiceForPayment(invoice, { ...paid, plan: "school_pro" }), { ok: false, code: 13, reason: "invoice_plan_mismatch" })
  assert.deepEqual(checkInvoiceForPayment({ ...invoice, amount_kzt: 20000 }, paid), { ok: false, code: 12, reason: "invoice_amount_mismatch" })
  // Ученик не покупает школьный тариф: отказ ещё до списания денег.
  assert.deepEqual(checkInvoiceForPayment({ ...invoice, role: "student" }, paid), { ok: false, code: 13, reason: "role_cannot_buy_plan" })
  assert.deepEqual(checkInvoiceForPayment({ ...invoice, expired: true }, paid), { ok: false, code: 20, reason: "invoice_expired" })
  assert.deepEqual(checkInvoiceForPayment({ ...invoice, paid: true }, paid), { ok: false, code: 13, reason: "invoice_paid" })
})

test("checkout sells only plans that are on sale and records an invoice", () => {
  assert.equal(getSalePlanById("solo"), null)
  assert.equal(getSalePlanById("school_pro")?.id, "school_pro")
  const checkout = read("src/app/api/billing/checkout/route.ts")
  assert.ok(checkout.includes("getSalePlanById(body?.planId)"))
  assert.ok(checkout.includes('admin.rpc("tlc_billing_create_invoice"'))
  assert.ok(checkout.includes("const invoiceId = `bs-${crypto.randomUUID()}`"))
})

test("billing SQL: failures never downgrade, repeat payments extend, invoices are service-only", () => {
  const sql = read("supabase/migrations/20261203160000_billing_invoices.sql")
  const body = sql.slice(sql.indexOf("create or replace function tlc_billing.apply_billing_event"), sql.indexOf("create or replace function public.tlc_billing_create_invoice"))
  const failBranch = body.slice(body.indexOf("if p_status <> 'active' then"), body.indexOf("select p.role into v_profile_role"))
  assert.ok(failBranch.length > 0)
  assert.doesNotMatch(failBranch, /insert into tlc_billing\.organizations|update tlc_billing\.organizations|insert into tlc_billing\.subscriptions/)
  assert.match(failBranch, /if p_status = 'canceled' and v_subject_id is not null and p_external_id is not null then/)
  assert.match(failBranch, /and s\.external_id = p_external_id;/)
  assert.ok(body.indexOf("if p_status <> 'active' then") < body.indexOf("update tlc_billing.organizations"))
  assert.match(body, /then tlc_billing\.subscriptions\.current_period_end \+ \(excluded\.current_period_end - now\(\)\)/)
  assert.match(sql, /alter table tlc_billing\.checkout_invoices enable row level security;/)
  assert.match(sql, /revoke all on tlc_billing\.checkout_invoices from public, anon, authenticated;/)
  for (const fn of ["tlc_billing_create_invoice", "tlc_billing_invoice", "tlc_billing_apply_invoice_payment"]) {
    assert.match(sql, new RegExp(`revoke all on function public\\.${fn}\\([^)]*\\) from public, anon, authenticated;`), fn)
    assert.match(sql, new RegExp(`grant execute on function public\\.${fn}\\([^)]*\\) to service_role;`), fn)
  }
})
