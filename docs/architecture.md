# Архитектура

Brick Studio — одно приложение Next.js (App Router) с базой Supabase, размещённое на Vercel. Тот же сайт открывается в Android-оболочке Capacitor. Программы для роботов выполняются Pybricks на хабе, а браузер связывается с хабом по Bluetooth.

Где какой код лежит и какие правила для него действуют, окончательно задаёт [STANDARD.md, раздел 5](../STANDARD.md#5-технологии-и-расположение-кода). Этот документ объясняет, как части связаны.

## Общая схема

```
Браузер / Android WebView
  ├─ страницы Next.js (src/app)  ──►  обработчики /api/* на сервере Vercel
  │                                      ├─► Supabase (Postgres + RLS, Auth, Storage)
  │                                      ├─► Google Drive (PDF инструкций)
  │                                      └─► CloudPayments (оплата, уведомления)
  ├─ Supabase из браузера (публичный ключ + сессия пользователя, всё под RLS)
  └─ Web Bluetooth ──► хаб SPIKE Prime / EV3 с программой Pybricks (public/hub_program.py)
```

## Структура репозитория

| Папка | Что внутри |
| --- | --- |
| [`src/app`](../src/app/README.md) | Страницы и обработчики HTTP (`/api/*`). Каждая папка маршрута имеет свой README. |
| [`src/components`](../src/components/README.md) | React-компоненты по областям: `editor`, `instructions`, `play`, `roadmap`, `ranks`, `students`, `hud`, `billing`, `auth`, `ui` и другие. |
| [`src/lib`](../src/lib/README.md) | Логика без интерфейса: проекты, блоки и экспорт Pybricks, связь с хабом, ранги и роадмап, оплата, инструкции. |
| [`src/utils/supabase`](../src/utils/supabase/README.md) | Клиенты Supabase для браузера, сервера, middleware, публичного каталога и административный клиент. |
| [`src/middleware.ts`](../src/middleware.ts) | Политика безопасности контента (CSP) и обновление сессии для страниц. |
| [`public`](../public/README.md) | Общий для браузера, тестов и экспорта JavaScript (реестр блоков, компилятор программы), программа хаба `hub_program.py`, иконки, обложки. |
| [`supabase`](../supabase/README.md) | Базовая схема и миграции. См. [модель данных](./data-model.md). |
| [`tests`](../tests) | Тесты, подключаются в `tests/run.js`; Python-симуляция хаба. |
| [`scripts`](../scripts/README.md) | Подготовка PDF.js и компилятора хаба, подсчёт страниц PDF, сборка SQL для карты, локальный запуск по сети. |
| [`android`](../android/README.md), `android-shell` | Проект Capacitor и экран повторной попытки без сети. |
| [`diagnostics`](../diagnostics/README.md) | Отдельная Bluetooth-проверка для SPIKE. |
| [`specs`](../specs) | Спецификации фич и сценарии ручной проверки (например, проверка редактора на хабе). |
| [`docs`](./README.md) | Эта документация, планы и заметки. |
| `.agents`, `.specify` | Скилы и шаблоны для агентов разработки. |

## Конфигурация

- [`next.config.mjs`](../next.config.mjs) перенаправляет прежний маршрут `/controller.html` и сохраняет старые адреса входа, аватара и редактора.
- [`capacitor.config.ts`](../capacitor.config.ts) задаёт адрес Android-оболочки. Переопределение `TLC_ANDROID_SERVER_URL` принимает HTTPS без учётных данных в URL.
- [`postcss.config.mjs`](../postcss.config.mjs) подключает Tailwind и Autoprefixer. [`tailwind.config.ts`](../tailwind.config.ts) задаёт источники классов и переменные темы.
- [`vercel.json`](../vercel.json) задаёт регион, заголовки безопасности (в том числе разрешение Bluetooth) и отдачу `.py`-файлов хаба как текста без кэша.

## Страницы

| Адрес | Для кого | Что это |
| --- | --- | --- |
| `/` → `/dashboard` → `/home` | все | Главный экран с HUD по краям. |
| `/play` | ученик | Режимы «Путь к прайму» и «Песочница», тест «Знание». |
| `/ranks` | ученик | Лента рангов с собранными роботами. Старый адрес `/map` ведёт сюда. |
| `/instructions`, `/instructions/[slug]`, `/instructions/[slug]/read` | вошедшие | Каталог, карточка и читалка PDF. |
| `/projects`, `/editor` | все, гость тоже | Список программ и блочный редактор. Проекты гостя хранятся только в браузере. |
| `/teacher/students`, `/teacher/class` | преподаватель | Ученики, кто в сети, зачёты, лента класса, сезоны, QR-карточки входа. |
| `/teacher/quizzes` | преподаватель | Квизы: свои вопросы с очками «Знания», открываются ученикам. |
| `/teacher/instructions`, `/admin/instructions/drive` | преподаватель с правом публикации | Управление каталогом и публикация PDF из Drive. |
| `/teacher/school`, `/join` | преподаватель, ученик | Школа, группы и вход по коду приглашения. |
| `/billing` | все | Тарифы и оплата. |
| `/login`, `/register`, `/auth/callback` | все | Вход, регистрация (русский и казахский), вход через Google. |
| `/link-student` | родитель | Привязка к ученику по QR. |
| `/settings` | вошедшие | Настройки и выход из аккаунта. |
| `/display-camera` | все | Страница камеры телефона для блока «Дисплей». |
| `/battle-pass` | все | Заглушка «Скоро» для будущего Battle Pass. |

Точные правила доступа к страницам описаны в [README маршрутов](../src/app/README.md) (раздел Invariants) и проверяются в `src/utils/supabase/middleware.ts`. Права на данные проверяет база, а не только интерфейс.

## API

Обработчики в `src/app/api` сгруппированы так:

- `instructions/*`, `instruction-media/*` — каталог, карточка, предпросмотр, документ и скачивание PDF. Доступ к PDF проверяется в базе.
- `admin/instructions/*`, `admin/instruction-drive` — публикация и правка карточек, теги, загрузка.
- `projects/*`, `workspace`, `workspace-media/*`, `controller-layout` — проекты, настройки и медиа аккаунта.
- `school/*` — школа, группы, приглашения, участники, выдача QR-карточек ученикам.
- `billing/*` — выставление счёта, права по подписке, уведомления CloudPayments (подпись проверяется по HMAC).
- `roadmap/solo-check` — самопроверка карточки на тарифе Solo.
- `display` — обмен параметрами соединения для камеры телефона.

API не проходят через обновление сессии в middleware: каждый обработчик сам проверяет пользователя.

## Supabase из кода

- **Браузерный и серверный клиенты** используют только публичный ключ и сессию пользователя. Всё, что они читают и пишут, ограничено RLS и функциями базы с `security definer`, которые сами проверяют `auth.uid()`.
- **Административный клиент** (`src/utils/supabase/admin.ts`) работает с `SUPABASE_SERVICE_ROLE_KEY` и используется только на сервере: оплата, подписки, ID файлов Drive для предпросмотра.
- Большая часть логики обучения и оплаты живёт в SQL-функциях (`tlc_*`), а клиент лишь вызывает их через `rpc`. Например, правильный ответ на вопрос «Знания» клиент не получает: его проверяет база.

## Связь с роботом

1. Ученик собирает программу из блоков. Реестр блоков и модулей — `public/block-registry.js` и `public/block-modules.js`, модель доски — `src/lib/workspace.ts`.
2. Для пробного запуска и живого пульта программа компилируется в команды (`public/controller-program.js`) и исполняется в браузере (`src/lib/controller-runtime.ts`), а команды уходят по Bluetooth в программу хаба `public/hub_program.py`.
3. Для самостоятельного запуска `generatePybricks` в `src/lib/workspace.ts` создаёт отдельный файл Python, который загружают в Pybricks Code.
4. Программа хаба компилируется в браузере (`@pybricks/mpy-cross-v6`); исходник попадает в `src/lib/hub-program-source.ts` скриптом `scripts/sync-mpy-wasm.mjs`, руками этот файл не правят.

Требования к безопасности робота («Стоп» и потеря связи останавливают моторы и звук) — в [STANDARD.md, раздел 7](../STANDARD.md#7-безопасность-робота). Формат проектов и поведение блоков — в [справке по редактору](./editor.md).

## Инструкции

PDF лежат в Google Drive, обложки — в приватной корзине Supabase Storage `instruction-assets`, а метаданные и ID файлов — в таблицах `instructions` и `instruction_assets`. Читалка в приложении получает документ через свой маршрут после проверки доступа, ID файла в Drive в браузер не отдаётся. Подробности — в [настройке библиотеки инструкций](./instruction-library-setup.md).

## Оплата

`/api/billing/checkout` выписывает счёт (`tlc_billing.checkout_invoices`), CloudPayments присылает уведомление на `/api/billing/webhook/cloudpayments`, сервер проверяет подпись и вызывает функции базы, которые создают или продлевают подписку и школу. Права пользователя собирает `get_effective_entitlements` в базе и `src/lib/billing/entitlements.ts`.
