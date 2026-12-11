# Teacher instructions page

## Overview

Раздел «Инструкции» в интерфейсе учителя: учитель управляет общим каталогом инструкций, который ученик видит в режиме «Свободные инструкции».

## Interface

- `/teacher/instructions` рисует `TeacherInstructions`. Кнопка «Инструкции» стоит в HUD учителя рядом с «Ученики» (`TEACHER_NAV_TABS`). [page.tsx](./page.tsx)

## Invariants

- Ранги на карте видит и меняет только владелец (`isAdmin`), как и раньше: сервер проверяет это функциями `tlc_roadmap_*`.

- Доступ у учителя и администратора с правом `canPublishCatalog`; остальные видят предложение подписки или уходят на вход.

## Side Effects

- Все запросы идут в `/api/admin/instructions*`; права проверяются на сервере и в базе.

## Verification

- `npm test` (`tests/teacher-instructions.test.ts`, `tests/navigation-shell.test.ts`).
