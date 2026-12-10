# Старый адрес главной

## Overview

Рабочего стола больше нет. Адрес `/dashboard` сохранён для старых ссылок, закладок и установленного приложения.

## Interface

- `/dashboard` перенаправляет на `/home`. Выбор делает `homePath` в [auth-destination.ts](../../lib/auth-destination.ts).

## Invariants

- Родителя и незавершённую регистрацию middleware обрабатывает раньше этого перенаправления.

## Side Effects

- Нет.

## Verification

- `npm test` (`tests/guest-access.test.ts`).
