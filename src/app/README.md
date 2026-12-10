# TLC App Router

## Overview

Defines the Next.js pages and route handlers for the public site, robot workspace, accounts and instruction catalog.

## Interface

- `HomePage` redirects `/` to `/dashboard`, which resolves to the main screen `/home`. `page.tsx:HomePage`
- `RootLayout` provides shared metadata, viewport, access and workspace context, startup behavior, student navigation and achievement notifications. `layout.tsx:RootLayout`, `layout.tsx:metadata`, `layout.tsx:viewport`
- `Loading` renders the shared route loading status. `loading.tsx:Loading`
- [Instruction administration pages](./admin/README.md) — Contains the teacher-facing Drive PDF publication workflow.
- [TLC route handlers](./api/README.md) — Groups JSON APIs, publication endpoints, and instruction media and document responses.
- [Authentication routes](./auth/README.md) — Groups the authentication callback handler.
- [Главный экран](./home/README.md) — пустая страница `/home` с HUD по краям.
- [Старый адрес главной](./dashboard/README.md) — перенаправляет `/dashboard` на `/home`.
- [Robot block editor](./editor/README.md) — Loads one browser-local project, edits its sheets and control layouts, and exports or checks robot programs.
- [Local Markdown and text reader](./files/README.md) — Reads Markdown and text from files or folders the user selects in the browser.
- [Instruction catalog page](./instructions/README.md) — Renders the published instruction catalog with kit, text and cursor filters.
- [Student linking handoff](./link-student/README.md) — Receives a student QR link and passes its token to the profile flow.
- [Sign-in page](./login/README.md) — Signs in with a TLC login and password.
- [Account onboarding](./register/README.md) — Runs the Russian or Kazakh registration and profile completion flow.
- [Billing & plans page](./billing/page.tsx) — Displays `solo`, `school_mini`, and `school_pro` KZT plans and CloudPayments KZ / test checkout.
- [Join school page](./join/page.tsx) — Redeems school invite codes (`?code=...`).
- [Workspace settings page](./settings/README.md) — Exposes workspace appearance, panel, clock and account controls.
- [Teacher pages](./teacher/README.md) — Groups pages for teacher actions on student accounts.

## Invariants

- The root provider order places `AccountWorkspaceProvider` inside `AccessProvider`, with `AppStartup` around navigation. `layout.tsx:RootLayout`
- `middleware` bypasses API routes, `/`, `/display-camera`, `/auth/callback` and the manifest. With Supabase configuration present, `/dashboard` redirects to `/home`, which guests may open and `/editor` allows anonymous guests while authenticated users still enforce onboarding and parent redirects; `/billing` and `/join` (invite links) are viewable before sign-in; students may open `/teacher/school` to enter a school code; `/map`, `/play`, `/instructions`, `/teacher/roadmap`, `/teacher/school`, `/teacher/students` and Drive submission require login (and active subscription / org entitlement). `src/middleware.ts:middleware`, `src/utils/supabase/middleware.ts:createClient`

## Side Effects

- The root layout mounts the shared client providers. `layout.tsx:RootLayout`

## Verification

Run `npm test` from the repository root.
