# TLC route handlers

## Overview

Groups JSON APIs, publication endpoints, and instruction media and document responses.

## Subdirectories & Boundaries

- [Instruction administration APIs](./admin/README.md) — Groups configured Drive import and instruction publishing or editing endpoints.
- [Controller layout API](./controller-layout/README.md) — Stores a user's controller layout in Supabase Auth metadata.
- [Instruction media API](./instruction-media/README.md) — Groups stored catalog cover lookups.
- [Instruction catalog API](./instructions/README.md) — Exposes filtered, paginated instruction catalog reads.
- [Account workspace API](./workspace/README.md) — Loads and saves account-scoped workspace sections with revision checks.

- Billing APIs (`billing/entitlements`, `billing/checkout`, `billing/test-activate`, `billing/webhook/cloudpayments`) — Handle entitlements, CloudPayments KZ `Content-HMAC` webhooks, and gated test activations. `checkout` sells only plans in `SALE_PLANS` and records a server invoice (`tlc_billing_create_invoice`); the webhook trusts that invoice, not the widget data. Configure each CloudPayments notification URL with `?type=check|pay|fail|refund|recurrent`: Check refuses a mismatched invoice or role before the card is charged, Pay applies only a completed payment, Fail changes nothing, Refund/Cancel closes only the subscription that payment opened, Recurrent and Authorized are acknowledged without changes.
- School APIs (`school`, `school/groups`, `school/invites`, `school/invites/[inviteId]/revoke`, `school/members/remove`, `school/join`, `school/student-qr` — выдача QR-карточек входа через RPC `tlc_issue_student_qr`: смена пароля ученика, только своим ученикам) — Manage org groups, invites, and memberships.
- Solo roadmap check (`roadmap/solo-check`) — Server-verified Solo card completion.
