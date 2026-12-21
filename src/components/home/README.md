# Выбор набора на главном экране

## Overview

Ряд карточек конструкторов в центре `/home`: SPIKE Prime, EV3, WeDo 2.0, Arduino, VEX. Выбранный набор подсвечен, фон страницы меняется на его цвет, как в консолях.

## Interface

- `KitSelector` — радиогруппа карточек (клик, стрелки). [kit-selector.tsx](./kit-selector.tsx), стили [kit-selector.css](./kit-selector.css)
- `useKit` / `saveKit` — выбранный набор хранится в cookie `bs-kit`, чтобы его видел и сервер. [use-kit.ts](./use-kit.ts)
- `KitArt` — плоская картинка хаба: SPIKE и EV3 берутся из [hub-illustrations](../lab/hub-illustrations.tsx), остальные нарисованы в [kit-illustrations.tsx](./kit-illustrations.tsx).
- `KitStub` — заглушка для наборов без уроков и инструкций. [kit-stub.tsx](./kit-stub.tsx)
- Реестр наборов, цвета и ссылки урока — [kits.ts](../../lib/kits.ts); цвета фонов `--bs-kit-*` в [theme.css](../../app/theme.css).

## Invariants

- Уроки пока есть только у SPIKE и EV3 (`ready`); «Начать урок» ведёт им на `/play`, остальным на `/kit/<id>`, `/instructions` показывает их набор или заглушку.
- Варианты карточки `?style=…` временные, пока владелец не выберет один; остальные стили и панель выбора удаляются.

## Side Effects

- Запись cookie `bs-kit` на год.

## Verification

- `npx tsc --noEmit`; экран открыт в браузере на 1280×720, выбор каждого набора меняет фон.
