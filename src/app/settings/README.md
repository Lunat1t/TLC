# Workspace settings page

## Overview

Exposes workspace appearance settings and minimal account controls (nickname editing, sign-out, or sign-in).

## Interface

- `SettingsPage` at `/settings` uses `useWorkspaceSettings` for appearance changes and defaults, `WallpaperPicker` for custom backgrounds, `useAccess` for session/profile state, and `validateNickname` for display name updates. `page.tsx:SettingsPage`

## Invariants

- Appearance inputs wait for settings readiness and wallpaper work to finish.
- Страница занимает весь экран и не прокручивается на компьютере, планшете и телефоне в альбомной ориентации (проверено от 740×360). Вкладок и кнопки «На главную» нет: возврат — кнопки «Назад» и «Домой» HUD. Карточки «Профиль», «Подписка и школа» и «Это устройство» стоят в ряд, на узком экране друг под другом; стили — [settings.css](./settings.css). Заголовок стоит в полосе кнопок HUD между ними.
- «Звуки кнопок» переключает звуки интерфейса на этом устройстве (`setSoundsEnabled`, localStorage). Цветовых тем нет: всё приложение в светлой теме «Soft Pop».
- Ссылка на Android APK (`ANDROID_APK_URL`, the `android-latest` release built by `.github/workflows/android-apk.yml`); кнопка скрыта внутри приложения Android. `page.tsx:SettingsPage`
- Signed-in users can update `profiles.nickname` (trimmed, 1–60 characters) and sign out; anonymous users see only the `/login` link. `page.tsx:SettingsPage`

## Side Effects

- Updates workspace appearance through `useWorkspaceSettings`.
- Updates `profiles.nickname` in Supabase for the signed-in user and refreshes `AccessProvider` state via `updateProfile`.
- Sign-out invokes `signOutFromSupabase`, replaces the route with `/login`, and refreshes the router. `page.tsx:SettingsPage`

## Verification

Run `npm test` from the repository root.
