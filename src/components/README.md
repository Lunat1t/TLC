# Компоненты TLC

## Overview

React-компоненты страниц TLC. Основная оболочка связывает состояние аккаунта, рабочее место, запуск приложения и навигацию. [src/app/layout.tsx](../app/layout.tsx)

## Interface

- Провайдер сессии и экран запуска описаны в [auth](./auth/README.md).
- Блоки, область пульта и сессия контроллера описаны в [editor](./editor/README.md).
- Карточки каталога и постраничный PDF описаны в [instructions](./instructions/README.md).
- Хранилище настроек и программ описано в [lab](./lab/README.md).
- Оболочка и каталог приложений описаны в [navigation](./navigation/README.md).
- Квизы преподавателя описаны в [quizzes](./quizzes/README.md).
- Базовые элементы и анимированный орб описаны в [ui](./ui/README.md).

## Invariants

- `RootLayout` монтирует `AccessProvider` снаружи `AccountWorkspaceProvider`. Затем `AppStartup` оборачивает `StudentNavigation`. [src/app/layout.tsx](../app/layout.tsx)

## Verification

- Из корня репозитория запустите `npm test`.
