# Maintenance scripts

## Overview

Скрипты готовят воркер и WASM-декодеры PDF для браузера, считают страницы PDF на Google Drive, собирают SQL для расстановки роботов по рангам и ставят необязательные ключи загрузки на Drive.

## Interface

- [`sync-pdf-worker.mjs`](./sync-pdf-worker.mjs) runs from the `predev` and `prebuild` package hooks. Копирует воркер и папку `wasm/` PDF.js.
- [`imports/count_pdf_pages.mjs`](./imports/count_pdf_pages.mjs) считает страницы PDF по списку файлов Drive, читая только нужные диапазоны байт (около 1 МБ на файл). Файлы должны быть открыты по ссылке.
- [`imports/build_roadmap_seed.mjs`](./imports/build_roadmap_seed.mjs) по числу страниц собирает `pdf-page-counts-*.sql` и `roadmap-ranks-*.sql`. Ранги считает та же формула, что кнопка «Предложить по страницам» (`src/lib/roadmap-suggest.ts`).
- [`main()` in the Drive credential importer](./import_google_drive_service_account.py) accepts a service-account JSON file path.

## Invariants

- The PDF worker is copied from the installed `pdfjs-dist` package.
- Файл `roadmap-ranks-*.sql` не меняет роботов, которые уже стоят на карте. Карточка с рангом выше первого закрывает робота для учеников до достижения ранга, поэтому файл применяют только по решению владельца.
- The credential importer requires an existing local environment file and validates the account before replacing it.

## Side Effects

- The sync script creates `public/vendor` if needed and writes the PDF worker and `public/vendor/pdfjs-wasm`.
- Подсчёт страниц делает много запросов к Google Drive; при лимитах повторяет их с паузой и умеет продолжать с места остановки.
- The importer replaces the local environment file atomically, keeps its other settings, and sets permissions to `0600`.

## Verification

- Run `npm test` from the repository root for the shared suite.
