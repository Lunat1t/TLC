-- Урок для выбранных учеников: преподаватель видит всех своих учеников, отмечает нужных (обычно 4–5) и начинает урок;
-- у выбранных загорается кнопка входа, остальные урока не видят. Раньше урок шёл для группы или всей школы.
--
-- Приглашённые ученики — строки class_session_participants с пустым joined_at; вход заполняет его. Прежняя функция
-- tlc_class_start(группа) остаётся и теперь приглашает учеников группы (или всех своих), чтобы выкладка не ломала экран.

begin;

alter table tlc_learning.class_session_participants
  alter column joined_at drop not null,
  alter column joined_at drop default;
alter table tlc_learning.class_session_participants
  add column if not exists invited_at timestamptz not null default now();

-- Ученики, которых может вести этот преподаватель: на Plus и у администратора школы все ученики школы,
-- на Pro преподаватель видит только учеников своих групп (то же правило, что в «Зачёте ученику»).
create or replace function tlc_learning.class_teachable_students()
returns table (student_id uuid, nickname text, group_id uuid, group_name text)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_scope record;
  v_plan text;
begin
  select * into v_scope from tlc_learning.class_teacher_scope();
  select o.plan into v_plan from tlc_billing.organizations o where o.id = v_scope.org_id;
  return query
    select sm.user_id, p.nickname, sm.group_id, g.name
    from tlc_billing.org_members sm
    join public.profiles p on p.id = sm.user_id
    left join tlc_billing.org_groups g on g.id = sm.group_id
    where sm.org_id = v_scope.org_id
      and sm.org_role = 'student'
      and sm.status = 'active'
      and (v_scope.org_role = 'school_admin' or v_plan = 'school_mini' or g.teacher_id = auth.uid())
    order by p.nickname, sm.user_id;
end;
$$;

create or replace function public.tlc_class_students()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'student_id', t.student_id, 'nickname', t.nickname, 'group_id', t.group_id, 'group_name', t.group_name
    ))
    from tlc_learning.class_teachable_students() t
  ), '[]'::jsonb);
end;
$$;

create or replace function public.tlc_class_start_for(p_student_ids uuid[])
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_ids uuid[];
  v_ok integer;
  v_session_id uuid;
begin
  perform tlc_learning.class_teacher_scope();
  v_ids := array(select distinct x from unnest(coalesce(p_student_ids, '{}'::uuid[])) as x);
  if coalesce(array_length(v_ids, 1), 0) = 0 then
    raise exception 'students required' using errcode = '22023';
  end if;
  if array_length(v_ids, 1) > 60 then
    raise exception 'too many students' using errcode = '22023';
  end if;

  select count(*) into v_ok from tlc_learning.class_teachable_students() t where t.student_id = any (v_ids);
  if v_ok <> array_length(v_ids, 1) then
    raise exception 'student outside school scope' using errcode = '42501';
  end if;

  update tlc_learning.class_sessions
  set status = 'ended', ended_at = now()
  where teacher_id = auth.uid() and status = 'active';

  insert into tlc_learning.class_sessions (org_id, group_id, teacher_id)
  select s.org_id, null, auth.uid() from tlc_learning.class_teacher_scope() s
  returning id into v_session_id;

  insert into tlc_learning.class_session_participants (session_id, student_id, joined_at)
  select v_session_id, x, null from unnest(v_ids) as x;

  return jsonb_build_object('session_id', v_session_id, 'invited', array_length(v_ids, 1));
end;
$$;

-- Совместимость с прежним экраном: приглашает учеников группы (или всех своих).
create or replace function public.tlc_class_start(p_group_id uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  perform tlc_learning.class_teacher_scope();
  select array_agg(t.student_id) into v_ids
  from tlc_learning.class_teachable_students() t
  where p_group_id is null or t.group_id = p_group_id;
  return public.tlc_class_start_for(v_ids);
end;
$$;

-- Урок виден только приглашённым ученикам.
create or replace function public.tlc_class_active_for_student()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_session record;
begin
  perform tlc_learning.class_student_scope();
  select l.id, p.nickname as teacher_name, lp.joined_at is not null as joined
  into v_session
  from tlc_learning.class_session_participants lp
  join tlc_learning.class_sessions l on l.id = lp.session_id
  join public.profiles p on p.id = l.teacher_id
  where lp.student_id = auth.uid() and l.status = 'active'
  order by l.started_at desc
  limit 1;
  if v_session.id is null then
    return null;
  end if;
  return jsonb_build_object('session_id', v_session.id, 'teacher_name', v_session.teacher_name, 'joined', v_session.joined);
end;
$$;

create or replace function public.tlc_class_join(p_session_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform tlc_learning.class_student_scope();
  update tlc_learning.class_session_participants lp
  set joined_at = coalesce(lp.joined_at, now()), last_seen_at = now()
  from tlc_learning.class_sessions l
  where lp.session_id = p_session_id and lp.student_id = auth.uid()
    and l.id = lp.session_id and l.status = 'active';
  if not found then
    raise exception 'class session not available' using errcode = '42501';
  end if;
end;
$$;

-- Выбирать робота, слать страницу и отмечать «Собрал» может только вошедший ученик.
create or replace function tlc_learning.require_class_participant(p_session_id uuid)
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (
    select 1
    from tlc_learning.class_sessions l
    join tlc_learning.class_session_participants lp on lp.session_id = l.id
    where l.id = p_session_id and l.status = 'active' and lp.student_id = auth.uid() and lp.joined_at is not null
  ) then
    raise exception 'class session not active or not joined' using errcode = '42501';
  end if;
end;
$$;

-- Сетка: приглашённые ученики видны сразу, с отметкой, вошли ли они.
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
        'joined', lp.joined_at is not null,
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

revoke all on function tlc_learning.class_teachable_students() from public, anon, authenticated;
revoke all on function public.tlc_class_students() from public, anon;
revoke all on function public.tlc_class_start_for(uuid[]) from public, anon;
grant execute on function public.tlc_class_students() to authenticated;
grant execute on function public.tlc_class_start_for(uuid[]) to authenticated;

commit;
