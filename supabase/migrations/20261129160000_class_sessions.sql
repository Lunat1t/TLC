-- Сеансы класса («уроки» в интерфейсе): преподаватель начинает урок для группы (или для всей школы), ученики входят, выбирают робота по рангу,
-- отправляют номер страницы инструкции и отмечают «Собрал». Очки ставит только преподаватель (механика, логика, творчество)
-- существующей функцией tlc_roadmap_set_student_skill: отметка «Собрал» очков не даёт.
--
-- Таблица tlc_learning.lessons уже занята настройками уроков игрового обучения, поэтому здесь class_sessions.
-- Таблицы закрыты для прямого доступа, всё идёт через функции ниже. Новый урок преподавателя закрывает его прежний
-- незавершённый урок, поэтому забытые уроки не накапливаются.

begin;

create table if not exists tlc_learning.class_sessions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references tlc_billing.organizations(id) on delete cascade,
  group_id uuid references tlc_billing.org_groups(id) on delete set null,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'ended')),
  started_at timestamptz not null default now(),
  ended_at timestamptz
);

-- У преподавателя не больше одного идущего урока.
create unique index if not exists tlc_learning_class_sessions_one_active_per_teacher_uidx
  on tlc_learning.class_sessions (teacher_id) where status = 'active';
create index if not exists tlc_learning_class_sessions_org_active_idx
  on tlc_learning.class_sessions (org_id) where status = 'active';

create table if not exists tlc_learning.class_session_participants (
  session_id uuid not null references tlc_learning.class_sessions(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  instruction_id uuid references public.instructions(id) on delete set null,
  page integer check (page is null or page >= 1),
  pages integer check (pages is null or pages >= 1),
  built_at timestamptz,
  primary key (session_id, student_id)
);

alter table tlc_learning.class_sessions enable row level security;
alter table tlc_learning.class_session_participants enable row level security;
revoke all on tlc_learning.class_sessions, tlc_learning.class_session_participants from public, anon, authenticated;

-- Преподаватель или администратор школы с активной подпиской: его школа и роль.
create or replace function tlc_learning.class_teacher_scope()
returns table (org_id uuid, org_role text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  return query
    select m.org_id, m.org_role
    from tlc_billing.org_members m
    where m.user_id = auth.uid()
      and m.status = 'active'
      and m.org_role in ('school_admin', 'teacher')
      and tlc_billing.has_active_subscription('org', m.org_id)
    limit 1;
  if not found then
    raise exception 'active school subscription required' using errcode = '42501';
  end if;
end;
$$;

-- Ученик школы с активной подпиской: его школа и группа.
create or replace function tlc_learning.class_student_scope()
returns table (org_id uuid, group_id uuid)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  return query
    select m.org_id, m.group_id
    from tlc_billing.org_members m
    where m.user_id = auth.uid()
      and m.status = 'active'
      and m.org_role = 'student'
      and tlc_billing.has_active_subscription('org', m.org_id)
    limit 1;
  if not found then
    raise exception 'student of an active school required' using errcode = '42501';
  end if;
end;
$$;

-- Начать урок. Без группы урок идёт для всей школы (на Plus групп нет). Группу может выбрать администратор школы
-- или её преподаватель. Прежний идущий урок этого преподавателя закрывается.
create or replace function public.tlc_class_start(p_group_id uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_scope record;
  v_session_id uuid;
begin
  select * into v_scope from tlc_learning.class_teacher_scope();

  if p_group_id is not null and not exists (
    select 1 from tlc_billing.org_groups g
    where g.id = p_group_id and g.org_id = v_scope.org_id
      and (v_scope.org_role = 'school_admin' or g.teacher_id = auth.uid())
  ) then
    raise exception 'group outside school scope' using errcode = '42501';
  end if;

  update tlc_learning.class_sessions
  set status = 'ended', ended_at = now()
  where teacher_id = auth.uid() and status = 'active';

  insert into tlc_learning.class_sessions (org_id, group_id, teacher_id)
  values (v_scope.org_id, p_group_id, auth.uid())
  returning id into v_session_id;

  return jsonb_build_object('session_id', v_session_id, 'group_id', p_group_id);
end;
$$;

create or replace function public.tlc_class_end(p_session_id uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  perform tlc_learning.class_teacher_scope();
  update tlc_learning.class_sessions
  set status = 'ended', ended_at = now()
  where id = p_session_id and teacher_id = auth.uid() and status = 'active';
  return found;
end;
$$;

-- Идущий урок для ученика: школьный урок или урок его группы.
create or replace function public.tlc_class_active_for_student()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_scope record;
  v_session record;
begin
  select * into v_scope from tlc_learning.class_student_scope();
  select l.id, l.group_id, p.nickname as teacher_name
  into v_session
  from tlc_learning.class_sessions l
  join public.profiles p on p.id = l.teacher_id
  where l.org_id = v_scope.org_id and l.status = 'active'
    and (l.group_id is null or l.group_id is not distinct from v_scope.group_id)
  order by l.started_at desc
  limit 1;
  if v_session.id is null then
    return null;
  end if;
  return jsonb_build_object(
    'session_id', v_session.id,
    'teacher_name', v_session.teacher_name,
    'joined', exists (
      select 1 from tlc_learning.class_session_participants lp
      where lp.session_id = v_session.id and lp.student_id = auth.uid()
    )
  );
end;
$$;

create or replace function tlc_learning.require_class_participant(p_session_id uuid)
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (
    select 1
    from tlc_learning.class_sessions l
    join tlc_learning.class_session_participants lp on lp.session_id = l.id
    where l.id = p_session_id and l.status = 'active' and lp.student_id = auth.uid()
  ) then
    raise exception 'class session not active or not joined' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.tlc_class_join(p_session_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_scope record;
begin
  select * into v_scope from tlc_learning.class_student_scope();
  if not exists (
    select 1 from tlc_learning.class_sessions l
    where l.id = p_session_id and l.status = 'active' and l.org_id = v_scope.org_id
      and (l.group_id is null or l.group_id is not distinct from v_scope.group_id)
  ) then
    raise exception 'class session not available' using errcode = '42501';
  end if;
  insert into tlc_learning.class_session_participants (session_id, student_id)
  values (p_session_id, auth.uid())
  on conflict (session_id, student_id) do update set last_seen_at = now();
end;
$$;

-- Выбор робота: доступ проверяет та же функция, что открывает инструкцию (ранг ученика на сервере).
create or replace function public.tlc_class_pick_robot(p_session_id uuid, p_instruction_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_slug text;
  v_access jsonb;
begin
  perform tlc_learning.require_class_participant(p_session_id);
  select i.slug into v_slug from public.instructions i where i.id = p_instruction_id and i.status = 'published';
  if v_slug is null then
    raise exception 'instruction not found' using errcode = '22023';
  end if;
  v_access := public.tlc_instruction_access(v_slug);
  if coalesce((v_access ->> 'allowed')::boolean, false) is not true then
    raise exception 'instruction_rank_locked' using errcode = '42501';
  end if;
  update tlc_learning.class_session_participants
  set instruction_id = p_instruction_id, page = null, pages = null, built_at = null, last_seen_at = now()
  where session_id = p_session_id and student_id = auth.uid();
  return jsonb_build_object('instruction_id', p_instruction_id);
end;
$$;

-- Ход сборки: страница инструкции.
create or replace function public.tlc_class_report(p_session_id uuid, p_page integer, p_pages integer)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform tlc_learning.require_class_participant(p_session_id);
  if p_page is null or p_pages is null or p_page < 1 or p_pages < 1 or p_page > p_pages then
    raise exception 'invalid page' using errcode = '22023';
  end if;
  update tlc_learning.class_session_participants
  set page = p_page, pages = p_pages, last_seen_at = now()
  where session_id = p_session_id and student_id = auth.uid() and instruction_id is not null;
end;
$$;

-- «Собрал»: только отметка для преподавателя, очков не даёт.
create or replace function public.tlc_class_mark_built(p_session_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform tlc_learning.require_class_participant(p_session_id);
  update tlc_learning.class_session_participants
  set built_at = coalesce(built_at, now()), last_seen_at = now()
  where session_id = p_session_id and student_id = auth.uid() and instruction_id is not null;
end;
$$;

-- Сетка урока для преподавателя: кто вошёл, какой робот, страница, «Собрал» и данные для окна оценок
-- (карточка роадмапа с очками и уже поставленные навыки).
create or replace function public.tlc_class_board(p_session_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_scope record;
  v_session tlc_learning.class_sessions;
begin
  select * into v_scope from tlc_learning.class_teacher_scope();
  select * into v_session from tlc_learning.class_sessions l
  where l.id = p_session_id and l.org_id = v_scope.org_id
    and (l.teacher_id = auth.uid() or v_scope.org_role = 'school_admin');
  if not found then
    raise exception 'class session not found' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'session_id', v_session.id,
    'status', v_session.status,
    'started_at', v_session.started_at,
    'group_id', v_session.group_id,
    'participants', coalesce((
      select jsonb_agg(jsonb_build_object(
        'student_id', lp.student_id,
        'nickname', sp.nickname,
        'joined_at', lp.joined_at,
        'last_seen_at', lp.last_seen_at,
        'instruction_id', lp.instruction_id,
        'title', i.title,
        'kit', i.kit,
        'page', lp.page,
        'pages', lp.pages,
        'built_at', lp.built_at,
        'card_id', c.id,
        'mechanics_points', c.mechanics_points,
        'logic_points', c.logic_points,
        'creativity_points', c.creativity_points,
        'done', coalesce((
          select jsonb_agg(p.skill)
          from tlc_learning.roadmap_card_progress p
          where p.student_id = lp.student_id and p.card_id = c.id
        ), '[]'::jsonb)
      ) order by sp.nickname, lp.student_id)
      from tlc_learning.class_session_participants lp
      join public.profiles sp on sp.id = lp.student_id
      left join public.instructions i on i.id = lp.instruction_id
      left join tlc_learning.roadmap_cards c on c.instruction_id = lp.instruction_id and c.kit = i.kit
      where lp.session_id = v_session.id
    ), '[]'::jsonb)
  );
end;
$$;

-- Идущий урок самого преподавателя (чтобы после обновления страницы вернуться к сетке).
create or replace function public.tlc_class_current()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform tlc_learning.class_teacher_scope();
  select l.id into v_id from tlc_learning.class_sessions l
  where l.teacher_id = auth.uid() and l.status = 'active';
  return case when v_id is null then null else jsonb_build_object('session_id', v_id) end;
end;
$$;

revoke all on function tlc_learning.class_teacher_scope() from public, anon, authenticated;
revoke all on function tlc_learning.class_student_scope() from public, anon, authenticated;
revoke all on function tlc_learning.require_class_participant(uuid) from public, anon, authenticated;
revoke all on function public.tlc_class_start(uuid) from public, anon;
revoke all on function public.tlc_class_end(uuid) from public, anon;
revoke all on function public.tlc_class_active_for_student() from public, anon;
revoke all on function public.tlc_class_join(uuid) from public, anon;
revoke all on function public.tlc_class_pick_robot(uuid, uuid) from public, anon;
revoke all on function public.tlc_class_report(uuid, integer, integer) from public, anon;
revoke all on function public.tlc_class_mark_built(uuid) from public, anon;
revoke all on function public.tlc_class_board(uuid) from public, anon;
revoke all on function public.tlc_class_current() from public, anon;
grant execute on function public.tlc_class_start(uuid) to authenticated;
grant execute on function public.tlc_class_end(uuid) to authenticated;
grant execute on function public.tlc_class_active_for_student() to authenticated;
grant execute on function public.tlc_class_join(uuid) to authenticated;
grant execute on function public.tlc_class_pick_robot(uuid, uuid) to authenticated;
grant execute on function public.tlc_class_report(uuid, integer, integer) to authenticated;
grant execute on function public.tlc_class_mark_built(uuid) to authenticated;
grant execute on function public.tlc_class_board(uuid) to authenticated;
grant execute on function public.tlc_class_current() to authenticated;

commit;
