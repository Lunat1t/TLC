-- «Путь к славе»: ученик сам входит в игру, учителю не нужно создавать урок и приглашать учеников.
-- Вместо сеансов класса теперь присутствие: пока ученик в аккаунте, его вкладка раз в полминуты отмечается в базе,
-- а читалка инструкции добавляет выбранного робота и страницу. Учитель видит учеников онлайн с их ходом сборки
-- и может ставить зачёт только онлайн-ученику. Ученик без сигнала дольше 90 секунд считается оффлайн.
--
-- Прежние сеансы (class_sessions, class_session_participants и функции tlc_class_*) удаляются: приглашений больше нет.
-- Функции class_teacher_scope, class_student_scope и class_teachable_students остаются, на них держится доступ.

begin;

drop function if exists public.tlc_class_start(uuid);
drop function if exists public.tlc_class_start_for(uuid[]);
drop function if exists public.tlc_class_end(uuid);
drop function if exists public.tlc_class_active_for_student();
drop function if exists public.tlc_class_join(uuid);
drop function if exists public.tlc_class_pick_robot(uuid, uuid);
drop function if exists public.tlc_class_report(uuid, integer, integer);
drop function if exists public.tlc_class_mark_built(uuid);
drop function if exists public.tlc_class_board(uuid);
drop function if exists public.tlc_class_current();
drop function if exists public.tlc_class_students();
drop function if exists tlc_learning.require_class_participant(uuid);
drop table if exists tlc_learning.class_session_participants;
drop table if exists tlc_learning.class_sessions;

-- Одна строка на ученика: когда он был в сети и что делает сейчас.
create table if not exists tlc_learning.student_presence (
  student_id uuid primary key references public.profiles(id) on delete cascade,
  last_seen_at timestamptz not null default now(),
  instruction_id uuid references public.instructions(id) on delete set null,
  page integer check (page is null or page >= 1),
  pages integer check (pages is null or pages >= 1),
  built_at timestamptz
);

alter table tlc_learning.student_presence enable row level security;
revoke all on tlc_learning.student_presence from public, anon, authenticated;

create or replace function tlc_learning.is_student_online(p_student_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from tlc_learning.student_presence sp
    where sp.student_id = p_student_id and sp.last_seen_at > now() - interval '90 seconds'
  );
$$;

-- Пульс ученика. Без параметров только отмечает, что он в сети; с роботом ещё запоминает, что он собирает и на какой странице.
-- Доступ к роботу проверяет та же функция, что открывает инструкцию (ранг ученика на сервере). Смена робота сбрасывает «Собрал».
create or replace function public.tlc_presence_ping(
  p_instruction_id uuid default null,
  p_page integer default null,
  p_pages integer default null
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_slug text;
  v_access jsonb;
begin
  perform tlc_learning.class_student_scope();

  if p_instruction_id is null then
    insert into tlc_learning.student_presence (student_id) values (auth.uid())
    on conflict (student_id) do update set last_seen_at = now();
    return;
  end if;

  if p_page is null or p_pages is null or p_page < 1 or p_pages < 1 or p_page > p_pages then
    raise exception 'invalid page' using errcode = '22023';
  end if;
  select i.slug into v_slug from public.instructions i where i.id = p_instruction_id and i.status = 'published';
  if v_slug is null then
    raise exception 'instruction not found' using errcode = '22023';
  end if;
  v_access := public.tlc_instruction_access(v_slug);
  if coalesce((v_access ->> 'allowed')::boolean, false) is not true then
    raise exception 'instruction_rank_locked' using errcode = '42501';
  end if;

  insert into tlc_learning.student_presence (student_id, instruction_id, page, pages)
  values (auth.uid(), p_instruction_id, p_page, p_pages)
  on conflict (student_id) do update set
    last_seen_at = now(),
    instruction_id = excluded.instruction_id,
    page = excluded.page,
    pages = excluded.pages,
    built_at = case
      when tlc_learning.student_presence.instruction_id is not distinct from excluded.instruction_id
        then tlc_learning.student_presence.built_at
      else null
    end;
end;
$$;

-- «Собрал»: только отметка для преподавателя, очков не даёт.
create or replace function public.tlc_presence_mark_built()
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform tlc_learning.class_student_scope();
  update tlc_learning.student_presence
  set built_at = coalesce(built_at, now()), last_seen_at = now()
  where student_id = auth.uid() and instruction_id is not null;
end;
$$;

-- Ученики преподавателя с признаком «онлайн» и ходом сборки. Ход виден только у онлайн-учеников.
-- Список учеников тот же, что раньше: на Plus и у администратора школы все ученики школы, на Pro только своих групп.
create or replace function public.tlc_students_online()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  return coalesce((
    select jsonb_agg(row_json order by is_online desc, nickname, student_id)
    from (
      select
        t.student_id,
        t.nickname,
        (sp.last_seen_at is not null and sp.last_seen_at > now() - interval '90 seconds') as is_online,
        jsonb_build_object(
          'student_id', t.student_id,
          'nickname', t.nickname,
          'group_id', t.group_id,
          'group_name', t.group_name,
          'online', sp.last_seen_at is not null and sp.last_seen_at > now() - interval '90 seconds',
          'last_seen_at', sp.last_seen_at,
          'instruction_id', case when sp.last_seen_at > now() - interval '90 seconds' then sp.instruction_id end,
          'title', case when sp.last_seen_at > now() - interval '90 seconds' then i.title end,
          'kit', case when sp.last_seen_at > now() - interval '90 seconds' then i.kit end,
          'page', case when sp.last_seen_at > now() - interval '90 seconds' then sp.page end,
          'pages', case when sp.last_seen_at > now() - interval '90 seconds' then sp.pages end,
          'built_at', case when sp.last_seen_at > now() - interval '90 seconds' then sp.built_at end
        ) as row_json
      from tlc_learning.class_teachable_students() t
      left join tlc_learning.student_presence sp on sp.student_id = t.student_id
      left join public.instructions i on i.id = sp.instruction_id
    ) s
  ), '[]'::jsonb);
end;
$$;

-- Зачёт: прежняя функция, но школьный преподаватель ставит его только онлайн-ученику.
-- Администратор инструкций (владелец) проверку онлайна обходит, как и проверку школы.
create or replace function public.tlc_roadmap_set_student_skill(
  p_student_id uuid,
  p_card_id uuid,
  p_skill text,
  p_done boolean
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_card tlc_learning.roadmap_cards;
  v_rank integer;
begin
  perform tlc_learning.require_roadmap_editor();
  perform tlc_learning.require_roadmap_student_access(p_student_id);
  if not public.is_instruction_admin() and not tlc_learning.is_student_online(p_student_id) then
    raise exception 'student offline' using errcode = '55000';
  end if;
  perform tlc_learning.lock_student(p_student_id);

  if p_skill is null or p_skill not in ('mechanics', 'logic', 'creativity', 'all') then
    raise exception 'invalid skill' using errcode = '22023';
  end if;

  select * into v_card from tlc_learning.roadmap_cards where id = p_card_id;
  if not found then
    raise exception 'card not found' using errcode = '22023';
  end if;

  if p_done then
    if p_skill in ('mechanics', 'all') and v_card.mechanics_points > 0 then
      insert into tlc_learning.roadmap_card_progress (student_id, card_id, skill, confirmed_by)
      values (p_student_id, p_card_id, 'mechanics', auth.uid())
      on conflict (student_id, card_id, skill) do nothing;
    end if;
    if p_skill in ('logic', 'all') and v_card.logic_points > 0 then
      insert into tlc_learning.roadmap_card_progress (student_id, card_id, skill, confirmed_by)
      values (p_student_id, p_card_id, 'logic', auth.uid())
      on conflict (student_id, card_id, skill) do nothing;
    end if;
    if p_skill in ('creativity', 'all') and v_card.creativity_points > 0 then
      insert into tlc_learning.roadmap_card_progress (student_id, card_id, skill, confirmed_by)
      values (p_student_id, p_card_id, 'creativity', auth.uid())
      on conflict (student_id, card_id, skill) do nothing;
    end if;
  else
    if p_skill = 'all' then
      delete from tlc_learning.roadmap_card_progress
      where student_id = p_student_id and card_id = p_card_id;
    else
      delete from tlc_learning.roadmap_card_progress
      where student_id = p_student_id and card_id = p_card_id and skill = p_skill;
    end if;
  end if;

  v_rank := tlc_learning.sync_student_kit_rank(p_student_id, v_card.kit);
  return jsonb_build_object('kit', v_card.kit, 'unlocked_rank', v_rank);
end;
$$;

revoke all on function tlc_learning.is_student_online(uuid) from public, anon, authenticated;
revoke all on function public.tlc_presence_ping(uuid, integer, integer) from public, anon;
revoke all on function public.tlc_presence_mark_built() from public, anon;
revoke all on function public.tlc_students_online() from public, anon;
grant execute on function public.tlc_presence_ping(uuid, integer, integer) to authenticated;
grant execute on function public.tlc_presence_mark_built() to authenticated;
grant execute on function public.tlc_students_online() to authenticated;

commit;
