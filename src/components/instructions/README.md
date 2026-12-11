# Каталог и чтение инструкций

## Overview

Клиентские компоненты показывают карточки инструкций, форму правки карточки и PDF с постраничным чтением.

## Interface

- Cards without a cover image show `CoverArt`: a block-palette colour, soft rings and an icon chosen by title (`coverStyle`), plus a kit badge; tiles zoom slightly on hover. The preview window shows the kit, summary, and counter with arrows at the bottom right. `cover-art.tsx`

- The card preview window browses loaded cards with arrows, ←/→ keys and a counter, locks page scroll and returns focus to the card on close. `instruction-catalog-cards.tsx`

- `InstructionCatalogCards` принимает `CatalogCard[]` и открывает выбранную карточку с действиями чтения, скачивания и редактирования. [instruction-catalog-cards.tsx](./instruction-catalog-cards.tsx)
- `PdfReader` принимает `slug`, `title`, опциональные `kit`, `instructionId` и `initialUserId`. Интерфейс из трёх частей: название, поворот и «во весь экран» встроены в HUD (в полном экране плавают в углу), «Назад» и «Домой» — кнопки HUD; страница целиком; снизу «Назад», «Шаг N из M» с полоской и крупное «Дальше». Масштаб — двойное касание или двойной щелчок и щипок, при увеличении появляется «Целиком». При возвращении к инструкции показывается «Продолжаем с шага N» с кнопкой «С начала». Пока читалка открыта, экран не гаснет (Wake Lock). Листание — стрелки, клавиши ←/→ и свайп. Предрендер `±1` страницы. Причины ошибок объясняет `describeReaderError`. [pdf-reader.tsx](./pdf-reader.tsx)

- `TeacherInstructions` — раздел «Инструкции» учителя (`/teacher/instructions`): поиск, набор, фильтры по тегу и (у владельца) по рангу. Нажатие на строку открывает одно окно `InstructionEditorDialog`: название, теги, место на карте с наградой (`RankSelect` и `RewardFields`, только владелец `isAdmin`; награда спрятана в «Ещё»), файл и обложка. Выбор галочками открывает панель: теги нажатием (добавить или убрать у всех выбранных), новый тег и «Поставить на ранг». Ранги пишет `useRankPlacement` функциями `tlc_roadmap_*`. Порядок карточек внутри ранга в этом разделе не меняется. [teacher-instructions.tsx](./teacher-instructions.tsx) · [instruction-editor.tsx](./instruction-editor.tsx)

## Invariants

- `InstructionCatalogCards` показывает действие редактирования после готовности `useAccess` при `canPublish`. Для обложки приоритет имеет `coverAssetId`, затем превью PDF при `hasPdf`. [instruction-catalog-cards.tsx](./instruction-catalog-cards.tsx)
- `PdfReader` изолирует номер страницы, поворот и локальный кэш PDF в IndexedDB по `userId` (или `"anon"`), перепроверяет доступ по рангу перед выдачей из кэша и ограничивает коэффициент плотности canvas значением 2 и размер каждого canvas четырьмя миллионами пикселей. [pdf-reader.tsx](./pdf-reader.tsx) · [reader-storage.ts](../../lib/instructions/reader-storage.ts)

## Side Effects

- `TeacherInstructions` читает все опубликованные карточки через `GET /api/admin/instructions`, а теги меняет через `POST /api/admin/instructions/topics` (`{ ids, add, remove }`, функция базы `change_instruction_topics_admin`). Экран обновляется сразу, список заново не грузится. Доступ только при `canPublishCatalog` (администратор или учитель с Pro).

- `editCard` читает данные карточки через `GET /api/admin/instructions/{id}`. `saveCard` отправляет форму через `PATCH` на тот же адрес и вызывает `router.refresh()` после успеха. [instruction-catalog-cards.tsx](./instruction-catalog-cards.tsx)
- `PdfReader` загружает PDF с `/api/instructions/{slug}/document` с поддержкой HTTP Range (`206`) с потоковой загрузкой, индикатором процентов и автоматическим сохранением полного документа в IndexedDB под ключом `{userId}:{slug}`. Состояние чтения хранится в `localStorage` под ключом `tlc-pdf-state:v1:{userId}:{slug}`. [pdf-reader.tsx](./pdf-reader.tsx)

## Verification

- Из корня репозитория запустите `npm test`.

## Performance

- По запросу пользователя восстановлена прежняя загрузка PDF: стандартные потоковая загрузка и предзагрузка PDF.js, проценты скачивания и автоматическое сохранение полного документа через `getData()`. Отдельная кнопка офлайн-сохранения удалена. Подгонка страницы по обеим осям и ограничение canvas сохранены.
- Фактический объём до первой страницы зависит от структуры исходного PDF и поддержки Range у источника. Нелинеаризованные файлы с разбросанными словарями страниц могут потребовать почти полной загрузки до первого показа. Для таких исходников следующий шаг — подготовка linearized PDF и проверка скорости защищённого маршрута с реальным Drive.
- Изменение размера наблюдается по обеим осям; отложенный предрендер соседей начинается после показа текущей страницы. Каждый активный рендер использует отдельный canvas, поэтому отмена при быстром перелистывании не пересекается с новым рендером.
