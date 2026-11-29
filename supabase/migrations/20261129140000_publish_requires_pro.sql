-- Публиковать и править карточки инструкций в общем каталоге могут администратор и учителя школы с активной подпиской Pro.
-- Раньше хватало роли учителя и завершённого профиля (can_publish_instruction).
--
-- can_publish_instruction остаётся как есть: по нему учителя читают все инструкции без ограничения по рангу
-- и ведут зачёты. Новая проверка нужна только для записи в каталог: публикация, правка карточки, обложки.
-- Уже опубликованные карточки не меняются. Подписку проверяем в момент действия: закончилась подписка, закрылось и право.

begin;

create or replace function public.can_publish_to_catalog()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null and (
    public.is_instruction_admin()
    or exists (
      select 1
      from public.profiles p
      join tlc_billing.org_members m
        on m.user_id = p.id and m.status = 'active' and m.org_role in ('teacher', 'school_admin')
      join tlc_billing.subscriptions s
        on s.subject_type = 'org' and s.subject_id = m.org_id
       and s.plan = 'school_pro' and s.status = 'active'
       and (s.current_period_end is null or s.current_period_end > now())
      where p.id = auth.uid() and p.role = 'teacher' and p.onboarding_complete
    )
  );
$$;

revoke all on function public.can_publish_to_catalog() from public, anon;
grant execute on function public.can_publish_to_catalog() to authenticated;

-- Функции записи в каталог: берём их текущие тела из каталога базы и меняем только проверку права,
-- чтобы не копировать тела по памяти. Перегрузки без старой проверки не трогаем; если не нашлось ни одной функции, миграция останавливается.
do $$
declare
  r record;
  v_def text;
  v_new text;
  v_count integer := 0;
begin
  for r in
    select p.oid, p.proname, pg_get_function_identity_arguments(p.oid) as args
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('publish_drive_instruction', 'update_instruction_card_admin')
      and p.prosrc like '%public.can_publish_instruction()%'
  loop
    v_def := pg_get_functiondef(r.oid);
    v_new := replace(v_def, 'public.can_publish_instruction()', 'public.can_publish_to_catalog()');
    if v_new = v_def then
      raise exception 'could not replace the check in %(%)', r.proname, r.args;
    end if;
    execute v_new;
    v_count := v_count + 1;
  end loop;
  if v_count = 0 then
    raise exception 'catalog write functions not found';
  end if;
end
$$;

-- Обложки: загрузка, чтение и удаление своих неопубликованных обложек тоже только по новой проверке.
alter policy "Teacher uploads own covers" on storage.objects
  with check (
    bucket_id = 'instruction-assets'
    and name ~ '^covers/[0-9a-f-]{36}[.](jpg|png|webp)$'
    and owner_id = (select auth.uid())::text
    and public.can_publish_to_catalog()
  );

alter policy "Teacher reads own covers" on storage.objects
  using (
    bucket_id = 'instruction-assets'
    and owner_id = (select auth.uid())::text
    and name like 'covers/%'
    and public.can_publish_to_catalog()
  );

alter policy "Teacher removes unused own covers" on storage.objects
  using (
    bucket_id = 'instruction-assets'
    and owner_id = (select auth.uid())::text
    and name like 'covers/%'
    and public.can_publish_to_catalog()
    and not public.is_published_cover_object(name)
  );

commit;
