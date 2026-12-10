# Главный экран

## Overview

Страница `/home` — главный экран для ученика, преподавателя и гостя. Пока пустая: видны только кнопки HUD по краям.

## Interface

- `HomeScreenPage` без содержимого. [page.tsx](./page.tsx)
- Адрес даёт `homePath` в [auth-destination.ts](../../lib/auth-destination.ts) и `getTopbarBrandTarget` в [navigation-shell.ts](../../lib/navigation-shell.ts); на нём HUD показывает полный набор кнопок.

## Invariants

- Гость открывает страницу без входа; родителя middleware отправляет в настройки.
- Роадмап, проекты и «Ученики» остаются кнопками разделов, а не главным экраном.

## Side Effects

- Нет.

## Verification

- `npm test`, `npx tsc --noEmit`; страница открыта в браузере.
