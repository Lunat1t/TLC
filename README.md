# Brick Studio

Платформа для обучения робототехнике на реальных наборах LEGO SPIKE Prime и MINDSTORMS EV3. Ученик собирает робота по инструкции и программирует его блоками, преподаватель ведёт урок и ставит навыки, родитель видит прогресс ребёнка.

Первый рынок — кружки и частные школы робототехники в Казахстане. Сайт: https://techlabcode.vercel.app. В коде и базе проект часто называется TLC.

## Что умеет

- **Роадмап и уроки.** Ученик начинает урок, проходит тест «Знание», собирает робота из колоды и отмечает «Собрал». Есть режимы «Путь к прайму» и «Песочница», восемь рангов и сезоны ([подробнее](./docs/learning-modes-and-ranks.md)).
- **Блочный редактор** для SPIKE Prime и EV3: листы, пробная проверка, экспорт Python для Pybricks, Bluetooth-подключение к SPIKE ([формат и блоки](./docs/editor.md)).
- **Преподаватель** видит, кто в сети и что собирает, ставит зачёты и выдаёт карточки входа по QR.
- **Родитель** привязывается к ученику по QR и смотрит прогресс.
- **Школы и группы:** коды приглашения, подписка, оплата через CloudPayments.
- **Android-приложение** — оболочка Capacitor вокруг сайта ([сборка](./docs/android-capacitor.md)).

Тарифы и планы — в [docs/product.md](./docs/product.md); планы не считаются готовыми функциями.

## Стек

Next.js 15 и React 19 (TypeScript, Tailwind), Supabase (Postgres, Auth, Storage), Vercel, Pybricks и Web Bluetooth, PDF.js, CloudPayments, Capacitor. Устройство кода — в [архитектуре](./docs/architecture.md).

## Запуск

Нужны Node.js 22+, Python 3.12 (для тестов) и отдельный тестовый проект Supabase — не боевой.

```sh
npm ci
npm run dev   # http://localhost:3000
```

Перед запуском создайте `.env.local` (он не попадает в git). Без первых двух переменных приложение остановится с понятной ошибкой:

| Переменная | Зачем |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Адрес проекта Supabase (вне `localhost` только HTTPS) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Публичный ключ Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Только сервер: оплата, подписки, обложки старых инструкций |
| `CLOUDPAYMENTS_PUBLIC_ID`, `CLOUDPAYMENTS_API_SECRET` | Оплата |
| `GOOGLE_DRIVE_*` | Необязательно: старая загрузка PDF на Drive |
| `TLC_ANDROID_SERVER_URL` | Другой адрес сайта для APK, только HTTPS |

Остальные переменные (`BRICK_STUDIO_LAN_DEV`, `DEV_ACCOUNT_PASSWORD`) описаны в [STANDARD.md](./STANDARD.md).

Собранная версия: `npm run build`, затем `npm start` (порт 8080). С телефона в той же сети: `npm run dev:lan` ([подробности](./docs/display-lan.md)).

**База.** Схема — [`supabase/schema.sql`](./supabase/schema.sql), затем миграции из [`supabase/migrations`](./supabase/migrations) по порядку. Таблицы описаны в [модели данных](./docs/data-model.md).

## Проверки

```sh
npx tsc --noEmit   # типы
npm test           # тесты и симуляция контроллера
npm run build      # сборка
```

То же запускает GitHub Actions на каждый PR и отправку в `main`. Проверка на настоящем хабе — в [быстрой проверке редактора](./specs/004-controller-block-program/quickstart.md).

## Выкладка

- Отправка в `main` сразу обновляет боевой сайт на Vercel. Переменные окружения задаются в настройках Vercel.
- Миграцию применяют раньше кода: сначала на тестовой базе, потом на боевой — только с разрешения владельца.
- APK нужно пересобирать (`android-apk.yml`) только при смене нативных плагинов и разрешений.

## Документация

[Архитектура](./docs/architecture.md) · [Модель данных](./docs/data-model.md) · [Режимы и ранги](./docs/learning-modes-and-ranks.md) · [Редактор](./docs/editor.md) · [Продукт и тарифы](./docs/product.md) · [Как вносить изменения](./docs/contributing.md) · [Все документы](./docs/README.md)

Правила проекта для людей и агентов — [STANDARD.md](./STANDARD.md); они важнее любого документа здесь.
