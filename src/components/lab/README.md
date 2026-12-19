# Хранилище аккаунта

## Overview

Общее состояние аккаунта: настройки и программы. Рабочий стол с виджетами удалён; сохранённые раньше секции `board` и `layout` остаются в базе, интерфейс их не показывает.

## Interface

- `AccountWorkspaceProvider` и `useAccountWorkspace` предоставляют значения секций `settings`, `layout`, `board` и совместимый снимок `projects`, а также операцию `update`. [account-workspace.tsx](./account-workspace.tsx)
- `useAccountProjects` читает и сохраняет программы. [account-projects.ts](./account-projects.ts)
- `WorkspaceSettings` и `useWorkspaceSettings` нормализуют и обновляют настройки. [workspace-settings.ts](./workspace-settings.ts)
- `HubIllustration` рисует хаб в окне выбора робота. [hub-illustrations.tsx](./hub-illustrations.tsx)

## Invariants

- `AccountWorkspaceProvider` пересоздаёт состояние при смене `userId` и отправляет обновления последовательно.
- Цветовых тем нет: старое поле `settings.skin` в профиле игнорируется.

## Side Effects

- Для вошедшего аккаунта читает и обновляет `/api/workspace`, гостя хранит в `localStorage`; черновики программ лежат в IndexedDB.

## Cloud synchronization and storage

- `AccountWorkspaceProvider` combines workspace sections (`settings`, `layout`, `board`) and per-program records into the existing UI context. The `projects` value is an in-memory compatibility snapshot, not a database array section. Both stores refresh on focus, visible return, reconnect and every 10 seconds while visible.
- `project-sync.ts` reads paginated program metadata from `/api/projects`; it fetches payloads only for changed records through `/api/projects/[projectId]` and saves only dirty programs. Each `account_projects` row has an owner, revision and deletion tombstone. Three-way comparisons preserve unrelated programs and refuse conflicting edits or stale resurrection. The size guard is 3.5 MB per program, with no shared library guard.
- Скачанные программы `project-sync.ts` копирует в IndexedDB-журнал (`tlc-project-cache:v1:<userId>:<id>`, только когда журнал передан). После перезагрузки страницы программа берётся из копии, если её ревизия совпала с ревизией из `/api/projects`; иначе скачивается заново. Копия удалённых в облаке программ стирается, при выходе из аккаунта `purgeProjectCache` очищает её (`settings/page.tsx:handleSignOut`).
- `project-journal.ts` commits program recovery/editor payloads to IndexedDB (`tlc-project-journal-v1`), outside localStorage's small quota. Cloud writes wait for successful recovery persistence; failed transactions do not report a saved program. Atomic editor generation checks prevent an older acknowledgement from removing newer queued edits. New drafts preserve only the target program/base; old localStorage drafts remain readable. Optional small-program cache is bounded to 500 KB per account and import plans retain hashes/IDs instead of entire source libraries.
- Workspace sections retain revision-protected serialized writes and merge independent entities. Notes and editor sessions do not silently replace dirty content. Normalized coordinates may have different pixel positions on different screen sizes. Guest projects and images remain local to the browser.
- `workspace-media` is a private bucket with owner-only immutable image paths. Authenticated uploads use validated JPEG/PNG/WebP files (2 MB decoded maximum) addressed by SHA256. Stable `/api/workspace-media/<hash>.<ext>` references require the current owner and return `private, no-store`; expiring access URLs are never persisted. Guest data URLs and external HTTPS board images still work.
- `/api/workspace-media/migrate` uploads embedded account images and replaces a complete section only after successful uploads and its revision check. Failures preserve the original section; deterministic paths make retries idempotent. Initial conversion finishes before editing is enabled; remaining failures are reported and retried. Replaced/orphan files are intentionally retained; future garbage collection must check references and pending writes.

## Release of separate storage

1. Apply `20261124073128_account_projects.sql`: it locks the legacy workspace table during backfill, validates source records, copies each program without dropping fields and freezes the old arrays as backups. Older clients must reload instead of continuing to save to a second store.
2. Apply `20261124073156_workspace_media.sql`: creates the private image bucket and owner policies.
3. Deploy the API/client together. New workspace requests skip frozen program arrays via `X-TLC-Program-Storage: records`.
4. Check two authenticated devices: distinct program changes, same-program conflict, delete while another editor is stale, reconnect recovery, new images/wallpapers, old-image conversion and account switching. Do not delete frozen program backups or orphan images as part of deployment.

Verify the hosted migration state before release. SQL backfill/RLS/CAS/rollback checks ran on isolated PostgreSQL/PGlite. Native IndexedDB was checked in a separate browser fixture; authenticated production behavior requires the release check.

## Verification

`npm test` includes workspace, per-program, journal and media regressions. Run `npx tsc --noEmit` and `npm run build` before release. Browser/dev sessions should be stopped after verification.
