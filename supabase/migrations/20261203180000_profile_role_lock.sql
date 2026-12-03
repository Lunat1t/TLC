-- Роль и данные регистрации меняются только при первой регистрации.
--
-- Раньше вошедший пользователь мог через API напрямую записать себе role = 'teacher'
-- (и login, onboarding_complete, student_link_token): у authenticated было право UPDATE на все
-- столбцы profiles. Учитель обходит ранги в tlc_instruction_access, поэтому ученик открывал
-- закрытые инструкции. Тот же обход давал повторный вызов complete_tlc_onboarding().
--
-- Теперь клиент правит только nickname и avatar — ровно то, что меняет сайт. Профиль создаёт
-- триггер handle_new_tlc_user, а регистрацию завершает complete_tlc_onboarding(): обе функции
-- работают от имени владельца и права клиента им не нужны.

begin;

revoke insert, update on public.profiles from anon, authenticated;
grant update (nickname, avatar, updated_at) on public.profiles to authenticated;

create or replace function public.complete_tlc_onboarding(p_login text,p_age integer,p_role text,p_disciplines text[] default '{}')
returns void language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if exists (select 1 from public.profiles where id = auth.uid() and onboarding_complete) then
    raise exception 'onboarding_already_complete' using errcode = '42501';
  end if;
  if p_login is null or p_login !~ '^[A-Za-z][A-Za-z0-9_-]{0,31}$' or (p_role <> 'parent' and (p_age is null or p_age not between 1 and 120)) or p_role is null or p_role not in ('student','teacher','parent') then raise exception 'Invalid onboarding profile'; end if;
  update public.profiles set login=p_login,nickname=coalesce(nullif((select concat_ws(' ',raw_user_meta_data->>'first_name',raw_user_meta_data->>'last_name') from auth.users where id=auth.uid()),''),p_login),age=case when p_role='parent' then null else p_age end,role=p_role,disciplines=case when p_role in ('teacher','student') then p_disciplines else '{}' end,onboarding_complete=true,updated_at=now() where id=auth.uid();
end $$;
revoke all on function public.complete_tlc_onboarding(text,integer,text,text[]) from public,anon;
grant execute on function public.complete_tlc_onboarding(text,integer,text,text[]) to authenticated;

commit;
