-- QR-вход: преподаватель выдаёт ученикам карточки с QR-кодом (логин и новый пароль).
-- Функция только отвечает, может ли текущий пользователь вести всех перечисленных учеников
-- (то же правило, что в «Зачёте ученику»). Пароль меняет сервер через административный ключ.
begin;

create or replace function public.tlc_can_teach_students(p_student_ids uuid[])
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_ids uuid[];
  v_ok integer;
begin
  if auth.uid() is null then return false; end if;
  select coalesce(array_agg(distinct id), '{}') into v_ids from unnest(p_student_ids) as id;
  if cardinality(v_ids) = 0 or cardinality(v_ids) > 60 then return false; end if;
  select count(*) into v_ok from tlc_learning.class_teachable_students() t where t.student_id = any (v_ids);
  return v_ok = cardinality(v_ids);
end;
$$;

revoke all on function public.tlc_can_teach_students(uuid[]) from public, anon;
grant execute on function public.tlc_can_teach_students(uuid[]) to authenticated;

commit;
