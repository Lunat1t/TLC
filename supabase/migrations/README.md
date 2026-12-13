# TLC database migrations

## Overview

Migrations extend the base profile schema and define the instruction library, account onboarding and family links, achievement awards, and workspace storage.

## Interface

- [Роль только при регистрации](./20261203180000_profile_role_lock.sql) оставляет клиенту право менять в `profiles` только `nickname` и `avatar`. Раньше любой мог записать себе `role = 'teacher'` и обойти ранги. `complete_tlc_onboarding()` отказывает, если регистрация уже завершена. Применена в TLC-test и в боевую базу 3 декабря 2026.
- [Счета и честные платежи](./20261203160000_billing_invoices.sql) добавляет `tlc_billing.checkout_invoices` и функции для service_role: `tlc_billing_create_invoice`, `tlc_billing_invoice`, `tlc_billing_apply_invoice_payment`. В `apply_billing_event` неудачная оплата больше не меняет подписку и школу, отмена закрывает только подписку своего платежа, повторная оплата того же тарифа продлевает срок. Применена в TLC-test и в боевую базу 3 декабря 2026.
- [Вход без PIN](./20261203140000_remove_pin_login.sql) меняет `resolve_tlc_pin_login()`: она принимает только пароль от 8 символов и больше не превращает 4 цифры в `tlc-pin-v1-XXXX`. Имя функции и лимит попыток прежние. Аккаунту с оставшимся PIN нужен сброс пароля. Применена в TLC-test и в боевую базу 3 декабря 2026; единственному аккаунту из окна PIN (5–6 ноября) пароль сброшен на случайный.
- [Доступ к PDF инструкций](./20261203120000_instruction_document_access.sql) закрывает `published_instruction_drive_file()` для `anon` и `authenticated`: раньше по slug любой получал ID файла в Drive и скачивал PDF без подписки и ранга. ID выдаёт `instruction_document_file()` после проверки `tlc_instruction_access` или права публиковать; каталогу хватает `published_instruction_has_pdf()`. Применять до выкладки кода. Применена в TLC-test и в боевую базу 3 декабря 2026.
- [Правка карты только владельцем](./20261128200000_roadmap_map_editor_owner_only.sql) добавляет `tlc_learning.require_roadmap_map_editor()` и ставит её в `tlc_roadmap_upsert_card`, `tlc_roadmap_reorder_rank`, `tlc_roadmap_delete_card` и `tlc_roadmap_bulk_set`. Раньше карту, одну на всех школы, мог править любой преподаватель с подпиской School. Чтение каталога и зачёты ученикам остаются на `require_roadmap_editor`.
- [Лимиты Plus и Pro](./20261129120000_plan_limits_plus_pro.sql) ставит в `tlc_billing.apply_billing_event` лимиты 1 учитель и 10 учеников для Plus (`school_mini`), 5 и 50 для Pro (`school_pro`), раньше было 1/30 и 25/300. Уже созданные школы подтягиваются к новым лимитам, если людей в них не больше лимита; иначе школа остаётся как есть. Применена в TLC-test и в боевую базу 29 ноября 2026.
- [Доли рангов](./20261128180000_roadmap_rank_shares.sql) заменяет единые 70% на свою долю очков для каждого ранга (30, 45, 60, 70, 75, 80, 85, 85%) в `tlc_learning.compute_kit_rank`. Те же числа лежат в `RANK_UNLOCK_PERCENT` в `src/lib/roadmap.ts`, тест следит за совпадением. Сохранённые ранги не снижаются.
- [Таблица роботов](./20261128160000_roadmap_table.sql) добавляет `instruction_assets.page_count`, поле `pages` в `tlc_roadmap_admin_catalog()` и функцию `tlc_roadmap_bulk_set(kit, items)` для массовой расстановки карточек. Функция атомарна, не удаляет карточки с зачётами учеников и требует права редактора роадмапа.
- [Восьмой ранг](./20261128120000_roadmap_eighth_rank.sql) расширяет номера рангов роадмапа до 0–7. Без этой миграции в ранг «Прайм» нельзя добавить роботов.

- [`instructions`, `instruction_assets`, and `instruction_steps`](./20261030_instruction_catalog.sql) store published cards and their assets. [`search_instruction_cards()` and `published_instruction_drive_file()`](./20261107120000_admin_instruction_card_edit.sql) query published cards and their current Drive documents.
- [`complete_tlc_onboarding()`](./20261106115152_onboarding_multi_directions.sql) records account setup. [`link_student_by_qr()` and `my_family_links()`](./20261105_parent_student_links.sql) manage and read parent and student relationships.
- [`award_mix_match_achievement()` and `set_my_mix_match_accessory()`](./20261106130000_mix_match_student_achievements.sql) record competition awards and accessory equipment.
- [`account_workspace` and `save_workspace_section()`](./20261110160000_account_workspace.sql) store settings, layout, and board data by account.

## Invariants

- [`instruction_slug_guard`](./20261030_instruction_catalog.sql) preserves the slug of a published or archived card. [`instruction_assets_one_current_document`](./20261107120000_admin_instruction_card_edit.sql) permits at most one current document per card.
- [`workspace_owner` and `save_workspace_section()`](./20261110160000_account_workspace.sql) scope workspace data to the current account. The save function returns `-1` if the supplied revision no longer matches.

## Side Effects

- [`publish_drive_instruction()`](./20261107120000_admin_instruction_card_edit.sql) inserts a published instruction, attaches its cover, and records its Drive document.
- [`award_mix_match_achievement()`](./20261106130000_mix_match_student_achievements.sql) writes an award for the selected student. [`save_workspace_section()`](./20261110160000_account_workspace.sql) inserts or updates the user's workspace section.

## Verification

The instructions below cover the original library rollout. Use the SQL migrations and the test project's applied history to determine which later account and library migrations it needs. Run `npm test` for the repository suite.

## Retained learning records

The already-applied [learning migration](./20261111080518_tlc_learning.sql) remains in the database history. The student roadmap, seasonal Battle Pass, ticket shop, and related wardrobe controls have been removed from the website. Its private tables are retained to avoid deleting any stored records; do not apply a destructive rollback without a separate data-retention decision.

Use a separate, non-production Supabase project for first application and checks. Apply `supabase/schema.sql` first if the project does not already have the TLC `profiles` table and Auth trigger. On an existing project, inspect its `profiles` policies and table definitions before applying any feature migration.

For a fresh test project, apply `supabase/schema.sql`, then the available SQL files in this order: `20261030_instruction_admins.sql`, `20261030_instruction_catalog.sql`, `20261030_instruction_storage.sql`, `20261104_instruction_drive_source.sql`, `20261105_security_cleanup.sql`, `20261105_instruction_admin_acl.sql`, `20261105_instruction_drive_revisions.sql`, and `20261105_instruction_drive_download.sql`. The profile policy grants authenticated users access only to their own profile; the admin migration adds trusted admin reads before any roster is exposed. The cleanup migrations remove the duplicate self-read policy, prevent direct Data API execution of the profile trigger function, and restrict the admin-check function to authenticated/service roles. The final migration exposes only a `has_pdf` flag on published catalog entries; the download route resolves the Drive file ID server-side.

The `instruction-assets` bucket is private and accepts images only. Covers are stored in Supabase Storage. The public catalog reads covers attached to published instructions. PDFs stay in Google Drive, and Supabase stores their metadata and file IDs. TLC checks Drive access before publishing. The download route redirects to Drive, while the in-app reader requests the document through its own route. Apply each migration once and record the version.

Never place a service-role key in browser code. The web app uses the existing publishable key and verified user session. Trusted `security definer` functions must check `auth.uid()` and the active Auth session before reading or writing protected rows. See `specs/001-instruction-library/quickstart.md` for the validation sequence.

For public-link publication apply `20261105_instruction_drive_link_publish.sql`, then `20261105_existing_profile_backfill.sql` to restore profiles for pre-existing Auth users. The teacher link form and public download route require only the Supabase URL/publishable key, with no Google service-account credentials.

## Subscriptions, schools, and Solo checks

Apply [20261123190000_subscriptions_and_schools.sql](./20261123190000_subscriptions_and_schools.sql) to add the `tlc_billing` schema (`solo`, `school_mini`, `school_pro`), invite codes, org-scoped teacher roadmap permissions, `get_effective_entitlements`, `complete_solo_card`, and `public.tlc_billing_apply_event` (`service_role` only).

## Публикация инструкций только с Pro

Apply [20261129140000_publish_requires_pro.sql](./20261129140000_publish_requires_pro.sql) after the subscriptions migration. It adds `public.can_publish_to_catalog()` (admin, or a teacher of an organization with an active `school_pro` subscription) and switches `publish_drive_instruction`, `update_instruction_card_admin` and the three cover policies in `storage.objects` to it. `can_publish_instruction()` is unchanged: it still lets teachers read all instructions and run roadmap checks. Apply the migration before deploying the app version that calls `can_publish_to_catalog`; until then the app hides publishing. Checked on `TLC-test`, not applied to production.
- `20261211120000_instruction_topics_bulk.sql` — `change_instruction_topics_admin(ids, add, remove)`: bulk tag edit for the teacher instructions manager; same right as card edit (`can_publish_to_catalog`). Not applied to any database yet.
- `20261211180000_catalog_topic_filter.sql` — `search_instruction_cards_by_topic`: the student catalog filters by tag in the database (the server used to scan only the first 300 cards). Apply before deploying the code that calls it.
- `20261212150000_student_qr_login.sql`, `20261212170000_student_qr_issue.sql` — QR-вход: `tlc_can_teach_students` и `tlc_issue_student_qr` (выдача нового пароля своим ученикам). Уже применены на боевой базе.
- `20261212200000_knowledge_quiz.sql` — тест «Знание» в начале урока: таблицы вопросов, прогресса и журнала, функции `tlc_knowledge_quiz`, `tlc_knowledge_answer`, `tlc_knowledge_points`, 45 вопросов с очками по сложности. Применять вместе с кодом.
- `20261212210000_points_scale.sql` — очки роботов ×5, потолок поля 100, редакторы карты принимают новые значения. Выполняется один раз и вместе с кодом: в нём пороги рангов ленты тоже ×5.
- `20261212220000_class_knowledge.sql` — `tlc_class_knowledge()`: очки «Знания» учеников преподавателя для страницы «Ученики» и ленты класса.
- `20261213090000_teacher_quizzes.sql` — квизы преподавателя: таблицы `teacher_quizzes`, `teacher_quiz_questions`, колонка `knowledge_log.teacher_question_id` (ответ засчитывается один раз), функции `tlc_teacher_quizzes`, `tlc_teacher_quiz_save`, `tlc_teacher_quiz_delete`, `tlc_teacher_question_save`, `tlc_teacher_question_delete`, `tlc_teacher_quiz_for_me`, `tlc_teacher_quiz_answer`. `knowledge_today` теперь считает только вопросы теста. Применять вместе с кодом; проверено на локальном Postgres с заглушками схем, ни на одну базу Supabase не применено.
- `20261213120000_teacher_quiz_min_rank.sql` — квизы «от ранга и выше» и случайные вопросы: `teacher_quizzes.min_rank`, функция `student_rank`, `tlc_teacher_quiz_save` с четвёртым аргументом `p_min_rank`, колонка `knowledge_log.review` (повторные ответы, первый по-прежнему один), `teacher_quiz_review_points` и `teacher_review_today`, новые `tlc_teacher_quiz_for_me` (раунд до 5 случайных вопросов, потом «Повторение») и `tlc_teacher_quiz_answer`. Применять вместе с кодом; проверено на локальном Postgres с заглушками схем, ни на одну базу Supabase не применено.
- `20261212230000_seasons.sql` — новый сезон: `season_archive`, `tlc_season_start(label, student_ids)` (архив результатов и обнуление очков, зачётов, «Знания» и прежних рангов) и `tlc_season_archive()`. Только свои ученики.
- `20261213150000_knowledge_bank_ten.sql` — банк «Знания» до 10 вопросов на ранг (добавляет 35) и рисунки-подсказки (`visual`); `tlc_knowledge_quiz` отдаёт `visual`. Выполняется один раз и вместе с кодом.

- `20261213170000_knowledge_bank_admin.sql` — список и правка вопросов теста «Знание» из окна «Квизы», только для администратора.
