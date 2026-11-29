# Ученики

## Overview

Страница преподавателя `/teacher/students`: все его ученики, их ранги и очки навыков по выбранному набору, зачёты за собранных роботов.

## Interface

- `TeacherStudents` — список с поиском и выбором набора; кнопка «Зачёт» раскрывает роботов карты с кнопками навыков. `teacher-students.tsx`
- Загрузка прогресса — [teacher-students.ts](../../lib/teacher-students.ts).

## Invariants

- Список и права проверяет база: `tlc_class_students` отдаёт только учеников своей школы (на Pro — своих групп).
- Ранг считает `computeKitRoadmapState`, как на карте ученика. Полученный ранг не понижается, поэтому перед зачётом, повышающим ранг, спрашивается подтверждение.
- Ученик, чей прогресс не загрузился, не показывается как «Железо без очков».

## Side Effects

- RPC `tlc_roadmap_admin_catalog`, `tlc_class_students`, `tlc_roadmap_student_progress` (по запросу на ученика, пачками), `tlc_roadmap_set_student_skill`.

## Verification

- `npm test` (`tests/teacher-students.test.ts`), `npx tsc --noEmit`, `npm run build`.
- Страницу открывают на компьютере и на телефоне в альбомной ориентации.
