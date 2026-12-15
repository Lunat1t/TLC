-- Режим «Миссии»: ученик крутит колесо фортуны, ему выпадает миссия, он собирает робота и программу на её тему.
-- Миссии ведёт преподаватель: готовые варианты копируются ему при первом открытии страницы, их можно править, удалять и добавлять свои.
-- Миссия считается выполненной, когда преподаватель поставит оценки за механику (0–5), логику (0–5) и творчество (0–10):
-- творчество весит больше, чем в других режимах. Очки пишутся в общий журнал knowledge_log, поэтому идут в ранг, на страницу «Класс» и в сезоны.
-- Колесо крутит база (random), чтобы выпавшую миссию нельзя было подменить в браузере. Одна активная миссия на ученика.
begin;

create table if not exists tlc_learning.mission_presets (
  id uuid primary key default gen_random_uuid(),
  position integer not null,
  title text not null check (char_length(title) between 1 and 80),
  brief text not null check (char_length(brief) <= 400)
);
alter table tlc_learning.mission_presets enable row level security;
revoke all on tlc_learning.mission_presets from anon, authenticated;

create table if not exists tlc_learning.teacher_missions (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete cascade,
  org_id uuid not null references tlc_billing.organizations(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  brief text not null default '' check (char_length(brief) <= 400),
  is_open boolean not null default true,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists teacher_missions_teacher on tlc_learning.teacher_missions (teacher_id) where archived_at is null;
alter table tlc_learning.teacher_missions enable row level security;
revoke all on tlc_learning.teacher_missions from anon, authenticated;

-- Выпавшая ученику миссия. Название и описание копируются, чтобы правка или удаление миссии не меняли выданное.
create table if not exists tlc_learning.mission_runs (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  mission_id uuid references tlc_learning.teacher_missions(id) on delete set null,
  title text not null,
  brief text not null default '',
  status text not null default 'active' check (status in ('active', 'submitted', 'graded')),
  spun_at timestamptz not null default now(),
  submitted_at timestamptz,
  graded_at timestamptz,
  graded_by uuid references auth.users(id) on delete set null,
  mechanics smallint check (mechanics between 0 and 5),
  logic smallint check (logic between 0 and 5),
  creativity smallint check (creativity between 0 and 10),
  points integer check (points between 0 and 20)
);
create index if not exists mission_runs_student on tlc_learning.mission_runs (student_id, spun_at desc);
-- У ученика одна миссия в работе: пока она не оценена, колесо закрыто.
create unique index if not exists mission_runs_one_open
  on tlc_learning.mission_runs (student_id) where status in ('active', 'submitted');
alter table tlc_learning.mission_runs enable row level security;
revoke all on tlc_learning.mission_runs from anon, authenticated;

-- Очки миссии живут в общем журнале «Знания»: у строки теперь один из трёх источников.
alter table tlc_learning.knowledge_log
  add column if not exists mission_run_id uuid references tlc_learning.mission_runs(id) on delete cascade;
alter table tlc_learning.knowledge_log drop constraint if exists knowledge_log_one_source;
alter table tlc_learning.knowledge_log
  add constraint knowledge_log_one_source check (
    (question_id is not null)::integer + (teacher_question_id is not null)::integer + (mission_run_id is not null)::integer = 1
  );
create unique index if not exists knowledge_log_mission_once
  on tlc_learning.knowledge_log (mission_run_id) where mission_run_id is not null;

insert into tlc_learning.mission_presets (position, title, brief) values
  (1, $m$Робот-спасатель$m$, $m$Построй робота, который находит «пострадавшего» и привозит его в безопасную зону. Придумай, как он будет искать и как заберёт груз.$m$),
  (2, $m$Робот-уборщик$m$, $m$Собери робота, который собирает «мусор» с поля и не выезжает за линию. Сделай так, чтобы он убирал стол сам.$m$),
  (3, $m$Робот-сторож$m$, $m$Робот охраняет зону: заметил, что кто-то подошёл, и поднимает тревогу звуком и движением.$m$),
  (4, $m$Робот-курьер$m$, $m$Доставь «посылку» из одной точки в другую по маршруту с поворотами и остановись ровно у цели.$m$),
  (5, $m$Робот-футболист$m$, $m$Собери робота, который бьёт по мячу и забивает гол. Подумай, как он будет целиться.$m$),
  (6, $m$Робот-танцор$m$, $m$Собери робота и запрограммируй танец со звуком. Чем интереснее движения, тем лучше.$m$),
  (7, $m$Робот-исследователь планеты$m$, $m$Робот едет по незнакомой планете, объезжает препятствия и находит «образец» нужного цвета.$m$),
  (8, $m$Робот-садовник$m$, $m$Сделай робота, который ухаживает за «грядками»: проезжает вдоль рядов и останавливается у каждой.$m$),
  (9, $m$Робот-подъёмник$m$, $m$Собери робота, который поднимает груз на «этаж» и опускает обратно, не роняя его.$m$),
  (10, $m$Робот-гонщик$m$, $m$Построй самого быстрого робота и проведи его по трассе с поворотами без вылетов.$m$),
  (11, $m$Робот-художник$m$, $m$Робот рисует фигуру на бумаге: квадрат, звезду или свой узор.$m$),
  (12, $m$Робот-помощник на кухне$m$, $m$Придумай робота, который что-то подаёт или переносит на кухне, и покажи, как он это делает.$m$);

-- Преподаватель этого ученика: то же правило, что у «Учеников» (class_teachable_students), но со стороны ученика.
create or replace function tlc_learning.mission_visible(p_mission uuid, p_student uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from tlc_learning.teacher_missions m
    join tlc_billing.organizations o on o.id = m.org_id
    join tlc_billing.org_members tm on tm.org_id = m.org_id and tm.user_id = m.teacher_id
      and tm.status = 'active' and tm.org_role in ('school_admin', 'teacher')
    join tlc_billing.org_members sm on sm.org_id = m.org_id and sm.user_id = p_student
      and sm.status = 'active' and sm.org_role = 'student'
    left join tlc_billing.org_groups g on g.id = sm.group_id
    where m.id = p_mission
      and m.is_open
      and m.archived_at is null
      and tlc_billing.has_active_subscription('org', m.org_id)
      and (tm.org_role = 'school_admin' or o.plan = 'school_mini' or g.teacher_id = m.teacher_id)
  );
$$;

-- Миссии преподавателя. Первый раз (нет ни одной записи, даже удалённой) ему копируются готовые варианты.
create or replace function public.tlc_teacher_missions()
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_scope record;
begin
  select * into v_scope from tlc_learning.class_teacher_scope();
  if not exists (select 1 from tlc_learning.teacher_missions where teacher_id = auth.uid()) then
    insert into tlc_learning.teacher_missions (teacher_id, org_id, title, brief)
    select auth.uid(), v_scope.org_id, p.title, p.brief
    from tlc_learning.mission_presets p
    order by p.position;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', m.id, 'title', m.title, 'brief', m.brief, 'is_open', m.is_open, 'updated_at', m.updated_at
    ) order by m.created_at, m.id)
    from tlc_learning.teacher_missions m
    where m.teacher_id = auth.uid() and m.archived_at is null
  ), '[]'::jsonb);
end;
$$;

create or replace function public.tlc_teacher_mission_save(
  p_mission uuid, p_title text, p_brief text, p_is_open boolean
)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_scope record;
  v_title text := trim(coalesce(p_title, ''));
  v_brief text := trim(coalesce(p_brief, ''));
  v_id uuid;
begin
  select * into v_scope from tlc_learning.class_teacher_scope();
  if char_length(v_title) not between 1 and 80 then raise exception 'bad title' using errcode = '22023'; end if;
  if char_length(v_brief) > 400 then raise exception 'brief too long' using errcode = '22023'; end if;
  if p_mission is null then
    insert into tlc_learning.teacher_missions (teacher_id, org_id, title, brief, is_open)
    values (auth.uid(), v_scope.org_id, v_title, v_brief, coalesce(p_is_open, true))
    returning id into v_id;
  else
    update tlc_learning.teacher_missions
    set title = v_title, brief = v_brief, is_open = coalesce(p_is_open, is_open), updated_at = now()
    where id = p_mission and teacher_id = auth.uid() and archived_at is null
    returning id into v_id;
    if v_id is null then raise exception 'mission not found' using errcode = '22023'; end if;
  end if;
  return v_id;
end;
$$;

-- Удаление только прячет миссию: уже выданные ученикам миссии и очки остаются.
create or replace function public.tlc_teacher_mission_delete(p_mission uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform tlc_learning.class_teacher_scope();
  update tlc_learning.teacher_missions set archived_at = now(), updated_at = now()
  where id = p_mission and teacher_id = auth.uid() and archived_at is null;
  if not found then raise exception 'mission not found' using errcode = '22023'; end if;
end;
$$;

-- Миссии учеников преподавателя: сданные первыми, потом в работе, потом последние оценённые.
create or replace function public.tlc_teacher_mission_runs()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform tlc_learning.class_teacher_scope();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', r.id, 'student_id', r.student_id, 'nickname', t.nickname, 'title', r.title, 'brief', r.brief,
      'status', r.status, 'spun_at', r.spun_at, 'submitted_at', r.submitted_at, 'graded_at', r.graded_at,
      'mechanics', r.mechanics, 'logic', r.logic, 'creativity', r.creativity, 'points', r.points
    ) order by (r.status = 'submitted') desc, (r.status = 'active') desc, coalesce(r.graded_at, r.submitted_at, r.spun_at) desc)
    from (
      select * from tlc_learning.mission_runs
      where student_id in (select s.student_id from tlc_learning.class_teachable_students() s)
        and (status <> 'graded' or graded_at > now() - interval '30 days')
      order by spun_at desc
      limit 200
    ) r
    join tlc_learning.class_teachable_students() t on t.student_id = r.student_id
  ), '[]'::jsonb);
end;
$$;

-- Оценка: механика 0–5, логика 0–5, творчество 0–10. Миссия должна быть сдана; очки — сумма трёх оценок.
create or replace function public.tlc_teacher_mission_grade(
  p_run uuid, p_mechanics integer, p_logic integer, p_creativity integer
)
returns integer
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_run tlc_learning.mission_runs;
  v_points integer;
begin
  perform tlc_learning.class_teacher_scope();
  if p_mechanics not between 0 and 5 or p_logic not between 0 and 5 or p_creativity not between 0 and 10 then
    raise exception 'bad marks' using errcode = '22023';
  end if;
  select * into v_run from tlc_learning.mission_runs where id = p_run for update;
  if not found
     or not exists (select 1 from tlc_learning.class_teachable_students() s where s.student_id = v_run.student_id) then
    raise exception 'mission not found' using errcode = '22023';
  end if;
  if v_run.status <> 'submitted' then raise exception 'mission not submitted' using errcode = '55000'; end if;
  v_points := p_mechanics + p_logic + p_creativity;
  update tlc_learning.mission_runs
  set status = 'graded', graded_at = now(), graded_by = auth.uid(),
      mechanics = p_mechanics, logic = p_logic, creativity = p_creativity, points = v_points
  where id = p_run;
  insert into tlc_learning.knowledge_log (student_id, mission_run_id, correct, points)
  values (v_run.student_id, p_run, true, v_points);
  return v_points;
end;
$$;

-- Колесо ученика: названия миссий. Есть открытые миссии его преподавателей — берём их, иначе готовые варианты.
create or replace function public.tlc_mission_pool()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_pool jsonb;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select jsonb_agg(jsonb_build_object('title', x.title) order by x.title) into v_pool
  from (
    select distinct m.title
    from tlc_learning.teacher_missions m
    where tlc_learning.mission_visible(m.id, auth.uid())
  ) x;
  if v_pool is null then
    select jsonb_agg(jsonb_build_object('title', p.title) order by p.position) into v_pool from tlc_learning.mission_presets p;
  end if;
  return coalesce(v_pool, '[]'::jsonb);
end;
$$;

create or replace function tlc_learning.mission_run_json(r tlc_learning.mission_runs)
returns jsonb
language sql immutable set search_path = ''
as $$
  select jsonb_build_object(
    'id', r.id, 'title', r.title, 'brief', r.brief, 'status', r.status, 'spun_at', r.spun_at,
    'submitted_at', r.submitted_at, 'graded_at', r.graded_at,
    'mechanics', r.mechanics, 'logic', r.logic, 'creativity', r.creativity, 'points', r.points
  );
$$;

-- Текущая миссия ученика (в работе или сдана) и последние оценённые.
create or replace function public.tlc_mission_current()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_run tlc_learning.mission_runs;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select * into v_run from tlc_learning.mission_runs
  where student_id = auth.uid() and status in ('active', 'submitted');
  return jsonb_build_object(
    'current', case when v_run.id is null then null else tlc_learning.mission_run_json(v_run) end,
    'history', coalesce((
      select jsonb_agg(tlc_learning.mission_run_json(h) order by h.graded_at desc)
      from (
        select * from tlc_learning.mission_runs
        where student_id = auth.uid() and status = 'graded'
        order by graded_at desc limit 5
      ) h
    ), '[]'::jsonb)
  );
end;
$$;

-- Крутит колесо: выбирает миссию случайно на сервере. Пока есть неоценённая миссия, колесо закрыто (код 55000).
create or replace function public.tlc_mission_spin()
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_pool jsonb := public.tlc_mission_pool();
  v_pick jsonb;
  v_title text;
  v_brief text;
  v_run tlc_learning.mission_runs;
begin
  if jsonb_array_length(v_pool) = 0 then raise exception 'no missions' using errcode = '22023'; end if;
  if exists (select 1 from tlc_learning.mission_runs where student_id = auth.uid() and status in ('active', 'submitted')) then
    raise exception 'mission in progress' using errcode = '55000';
  end if;
  v_pick := v_pool -> floor(random() * jsonb_array_length(v_pool))::integer;
  v_title := v_pick ->> 'title';
  select m.brief into v_brief
  from tlc_learning.teacher_missions m
  where m.title = v_title and tlc_learning.mission_visible(m.id, auth.uid())
  order by m.created_at limit 1;
  if v_brief is null then
    select p.brief into v_brief from tlc_learning.mission_presets p where p.title = v_title limit 1;
  end if;
  insert into tlc_learning.mission_runs (student_id, mission_id, title, brief)
  values (
    auth.uid(),
    (select m.id from tlc_learning.teacher_missions m where m.title = v_title and tlc_learning.mission_visible(m.id, auth.uid()) order by m.created_at limit 1),
    v_title, coalesce(v_brief, '')
  )
  returning * into v_run;
  return tlc_learning.mission_run_json(v_run);
end;
$$;

-- Ученик закончил и сдаёт миссию учителю.
create or replace function public.tlc_mission_submit()
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_run tlc_learning.mission_runs;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  update tlc_learning.mission_runs set status = 'submitted', submitted_at = now()
  where student_id = auth.uid() and status = 'active'
  returning * into v_run;
  if v_run.id is null then raise exception 'no active mission' using errcode = '22023'; end if;
  return tlc_learning.mission_run_json(v_run);
end;
$$;

-- Отказ от миссии, пока она не сдана: запись удаляется, колесо открывается снова.
create or replace function public.tlc_mission_cancel()
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  delete from tlc_learning.mission_runs where student_id = auth.uid() and status = 'active';
  if not found then raise exception 'no active mission' using errcode = '22023'; end if;
end;
$$;

revoke all on function tlc_learning.mission_visible(uuid, uuid) from public, anon, authenticated;
revoke all on function tlc_learning.mission_run_json(tlc_learning.mission_runs) from public, anon, authenticated;
revoke all on function public.tlc_teacher_missions() from public, anon;
revoke all on function public.tlc_teacher_mission_save(uuid, text, text, boolean) from public, anon;
revoke all on function public.tlc_teacher_mission_delete(uuid) from public, anon;
revoke all on function public.tlc_teacher_mission_runs() from public, anon;
revoke all on function public.tlc_teacher_mission_grade(uuid, integer, integer, integer) from public, anon;
revoke all on function public.tlc_mission_pool() from public, anon;
revoke all on function public.tlc_mission_current() from public, anon;
revoke all on function public.tlc_mission_spin() from public, anon;
revoke all on function public.tlc_mission_submit() from public, anon;
revoke all on function public.tlc_mission_cancel() from public, anon;
grant execute on function public.tlc_teacher_missions() to authenticated;
grant execute on function public.tlc_teacher_mission_save(uuid, text, text, boolean) to authenticated;
grant execute on function public.tlc_teacher_mission_delete(uuid) to authenticated;
grant execute on function public.tlc_teacher_mission_runs() to authenticated;
grant execute on function public.tlc_teacher_mission_grade(uuid, integer, integer, integer) to authenticated;
grant execute on function public.tlc_mission_pool() to authenticated;
grant execute on function public.tlc_mission_current() to authenticated;
grant execute on function public.tlc_mission_spin() to authenticated;
grant execute on function public.tlc_mission_submit() to authenticated;
grant execute on function public.tlc_mission_cancel() to authenticated;

commit;
