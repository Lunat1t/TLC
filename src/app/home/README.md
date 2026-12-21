# Главный экран

## Overview

Страница `/home` — главный экран для ученика, преподавателя и гостя. В духе домашнего экрана консоли: сверху ряд плиток наборов, под ним большой экран выбранного набора, по краям кнопки HUD.

## Interface

- `HomeScreenPage` с `KitSelector`: ряд плиток, экран выбранного набора с кнопкой «Начать» и раздел «Все наборы»; фон страницы берёт цвет набора (`--bs-kit-*` в theme.css). [page.tsx](./page.tsx), [kit-selector.tsx](../../components/home/kit-selector.tsx)
- Выбор хранится в cookie `bs-kit` (читает и сервер); реестр наборов — [kits.ts](../../lib/kits.ts). «Начать урок» у SPIKE и EV3 ведёт на `/play`, у остальных на заглушку `/kit/<id>`. Страница `/instructions` показывает только выбранный набор (переключателя SPIKE/EV3 на ней больше нет); у наборов без уроков — заглушка.
- Адрес даёт `homePath` в [auth-destination.ts](../../lib/auth-destination.ts) и `getTopbarBrandTarget` в [navigation-shell.ts](../../lib/navigation-shell.ts); на нём HUD показывает полный набор кнопок.

## Invariants

- Гость открывает страницу без входа; родителя middleware отправляет в настройки.
- Роадмап, проекты и «Ученики» остаются кнопками разделов, а не главным экраном.

## Side Effects

- Нет.

## Verification

- `npm test`, `npx tsc --noEmit`; страница открыта в браузере.
