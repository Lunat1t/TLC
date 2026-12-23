# Выбор набора на главном экране

## Overview

Ряд карточек конструкторов в центре `/home`: SPIKE Prime, EV3, WeDo 2.0, Arduino, VEX. Это карусель постеров (coverflow): лента замкнута по кругу; выбранный набор по центру в индиго, соседи уходят вглубь; фон страницы меняется на мягкий оттенок его цвета.

## Interface

- `KitSelector` — карусель на основе Skiper UI 47 ([skiper47.tsx](../ui/skiper-ui/skiper47.tsx), shadcn-реестр `@skiper-ui`, зависимость `swiper`; по лицензии нужна ссылка на Skiper UI, комментарий в файле оставлен). Выбор: свайп, клик по соседнему постеру, стрелки. [kit-selector.tsx](./kit-selector.tsx), стили [kit-selector.css](./kit-selector.css)
- `useKit` / `saveKit` — выбранный набор хранится в cookie `bs-kit`, чтобы его видел и сервер. [use-kit.ts](./use-kit.ts)
- `KitPoster` — постер набора: название на цвете набора и фото настоящего робота. Фон у всех вырезан. Картинки лежат в [kit-posters](../../../public/kit-posters/CREDITS.md) (там авторы и лицензии; для CC BY-SA автор виден на постере). [kit-poster.tsx](./kit-poster.tsx)
- `KitStub` — заглушка для наборов без уроков и инструкций. [kit-stub.tsx](./kit-stub.tsx)
- Реестр наборов, цвета и ссылки урока — [kits.ts](../../lib/kits.ts); цвета фонов `--bs-kit-*` в [theme.css](../../app/theme.css).

## Invariants

- Уроки пока есть только у SPIKE и EV3 (`ready`); «Начать урок» ведёт им на `/play`, остальным на `/kit/<id>`, `/instructions` показывает их набор или заглушку.
- Карточки не заходят под кнопки HUD: размер ограничен и шириной, и высотой экрана (проверено на 1920×1080, 1280×720 и 740×360).

## Side Effects

- Запись cookie `bs-kit` на год.

## Verification

- `npx tsc --noEmit`; экран открыт в браузере на 1280×720, выбор каждого набора меняет фон.
