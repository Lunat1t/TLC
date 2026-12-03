# Projects page

## Overview

`/projects` is the full list of the account's programs. It is the place for programs, and the start page for guests.

## Interface

- `ProjectsPage` shows projects as robot passports (hub-colored strip, hub picture, name and date) with search by name, a robot filter (SPIKE Prime or EV3) and sorting by update date, creation date or name. Each card opens `/editor?id=...` and has rename, download and delete actions. `page.tsx:ProjectsPage`
- New projects are created from the robot picker and file import. The picker pre-fills a distinct name («Программа N», `nextProjectName`) that the student can change; each card has a pencil button to rename. `page.tsx:create`, `page.tsx:importFile`
- Filtering and plural forms live in `src/lib/project-list.ts` (`filterProjects`, `countLabel`) and are covered by `tests/project-list.test.ts`.

- Unsaved copies kept on this device are listed at `/projects#drafts` and can be restored or downloaded. Programs made before signing in move into the account automatically. The install button registers `/sw.js` in a secure context. `page.tsx`, `src/components/projects/install-app-button.tsx`

## Invariants

- Buttons, cards and the picker play short sounds through `playUiSound` (`src/lib/ui-sound.ts`); the student can turn them off in Settings → «Звук». Game-style looks live in `src/app/theme.css` («Игровые кнопки и окна»).

- Reads and writes through `useAccountProjects`; `commit` passes the previous raw storage value so stale writes are refused. File imports are capped at 1,000,000 bytes.

## Verification

Run `npm test` from the repository root.
