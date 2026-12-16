-- Миссии без колеса: ученик тянет три карты-миссии и сам выбирает одну.
-- Карты выбирает база (random), и они хранятся до выбора: обновить страницу и получить другие нельзя.
-- Сменить взятую миссию можно один раз в день (по времени Алматы); брошенная миссия остаётся в журнале как 'dropped'.
-- Сдавая миссию, ученик прикладывает свою программу и/или пишет, что умеет робот: учитель видит это при оценке.
-- Старые функции колеса (tlc_mission_pool, tlc_mission_spin) остаются для страниц, открытых до обновления.
begin;

alter table tlc_learning.mission_runs drop constraint if exists mission_runs_status_check;
alter table tlc_learning.mission_runs
  add constraint mission_runs_status_check check (status in ('active', 'submitted', 'graded', 'dropped'));
alter table tlc_learning.mission_runs
  add column if not exists dropped_at timestamptz,
  add column if not exists project_id text,
  add column if not exists project_name text,
  add column if not exists project_hub text,
  add column if not exists project_blocks integer,
  add column if not exists note text not null default '' check (char_length(note) <= 200);

-- Три карты, которые ученик вытянул и ещё не выбрал. Одна раздача на ученика.
create table if not exists tlc_learning.mission_offers (
  student_id uuid primary key references auth.users(id) on delete cascade,
  options jsonb not null check (jsonb_typeof(options) = 'array'),
  drawn_at timestamptz not null default now()
);
alter table tlc_learning.mission_offers enable row level security;
revoke all on tlc_learning.mission_offers from anon, authenticated;

-- Колода ученика: открытые миссии его преподавателей (одна на название), иначе готовые варианты.
create or replace function tlc_learning.mission_deck(p_student uuid)
returns table (mission_id uuid, title text, brief text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  return query
  select distinct on (m.title) m.id, m.title, m.brief
  from tlc_learning.teacher_missions m
  where tlc_learning.mission_visible(m.id, p_student)
  order by m.title, m.created_at;
  if not found then
    return query select null::uuid, p.title, p.brief from tlc_learning.mission_presets p order by p.position;
  end if;
end;
$$;

create or replace function tlc_learning.mission_offer_json(p_options jsonb)
returns jsonb
language sql immutable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('title', o ->> 'title', 'brief', o ->> 'brief') order by n), '[]'::jsonb)
  from jsonb_array_elements(p_options) with ordinality as x(o, n);
$$;

create or replace function tlc_learning.mission_run_json(r tlc_learning.mission_runs)
returns jsonb
language sql immutable set search_path = ''
as $$
  select jsonb_build_object(
    'id', r.id, 'title', r.title, 'brief', r.brief, 'status', r.status, 'spun_at', r.spun_at,
    'submitted_at', r.submitted_at, 'graded_at', r.graded_at,
    'mechanics', r.mechanics, 'logic', r.logic, 'creativity', r.creativity, 'points', r.points,
    'project_name', r.project_name, 'project_hub', r.project_hub, 'project_blocks', r.project_blocks, 'note', r.note
  );
$$;

-- Сменил ли ученик миссию сегодня (по времени Алматы).
create or replace function tlc_learning.mission_swapped_today(p_student uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from tlc_learning.mission_runs
    where student_id = p_student and status = 'dropped'
      and (dropped_at at time zone 'Asia/Almaty')::date = (now() at time zone 'Asia/Almaty')::date
  );
$$;

-- Состояние ученика: миссия в работе или сдана, вытянутые карты, можно ли сменить миссию, последние оценённые.
create or replace function public.tlc_mission_current()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_run tlc_learning.mission_runs;
  v_offer jsonb;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select * into v_run from tlc_learning.mission_runs
  where student_id = auth.uid() and status in ('active', 'submitted');
  select tlc_learning.mission_offer_json(o.options) into v_offer from tlc_learning.mission_offers o where o.student_id = auth.uid();
  return jsonb_build_object(
    'current', case when v_run.id is null then null else tlc_learning.mission_run_json(v_run) end,
    'offer', case when v_run.id is null then v_offer else null end,
    'can_swap', not tlc_learning.mission_swapped_today(auth.uid()),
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

-- Вытянуть три карты. Уже вытянутые возвращаются те же. Пройденные миссии попадают в раздачу последними.
create or replace function public.tlc_mission_draw()
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_options jsonb;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if exists (select 1 from tlc_learning.mission_runs where student_id = auth.uid() and status in ('active', 'submitted')) then
    raise exception 'mission in progress' using errcode = '55000';
  end if;
  select o.options into v_options from tlc_learning.mission_offers o where o.student_id = auth.uid();
  if v_options is not null then return tlc_learning.mission_offer_json(v_options); end if;

  select jsonb_agg(jsonb_build_object('mission_id', d.mission_id, 'title', d.title, 'brief', d.brief))
  into v_options
  from (
    select c.* from tlc_learning.mission_deck(auth.uid()) c
    order by exists (
      select 1 from tlc_learning.mission_runs r where r.student_id = auth.uid() and r.status = 'graded' and r.title = c.title
    ), random()
    limit 3
  ) d;
  if v_options is null then raise exception 'no missions' using errcode = '22023'; end if;

  insert into tlc_learning.mission_offers (student_id, options) values (auth.uid(), v_options)
  on conflict (student_id) do nothing;
  select o.options into v_options from tlc_learning.mission_offers o where o.student_id = auth.uid();
  return tlc_learning.mission_offer_json(v_options);
end;
$$;

-- Выбрать одну из вытянутых карт (номер с нуля): она становится миссией в работе, остальные карты сбрасываются.
create or replace function public.tlc_mission_pick(p_index integer)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_options jsonb;
  v_card jsonb;
  v_run tlc_learning.mission_runs;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select o.options into v_options from tlc_learning.mission_offers o where o.student_id = auth.uid() for update;
  if v_options is null then raise exception 'no offer' using errcode = '22023'; end if;
  if p_index is null or p_index < 0 or p_index >= jsonb_array_length(v_options) then
    raise exception 'bad card' using errcode = '22023';
  end if;
  if exists (select 1 from tlc_learning.mission_runs where student_id = auth.uid() and status in ('active', 'submitted')) then
    raise exception 'mission in progress' using errcode = '55000';
  end if;
  v_card := v_options -> p_index;
  insert into tlc_learning.mission_runs (student_id, mission_id, title, brief)
  values (
    auth.uid(),
    (select m.id from tlc_learning.teacher_missions m where m.id = (v_card ->> 'mission_id')::uuid),
    v_card ->> 'title', coalesce(v_card ->> 'brief', '')
  )
  returning * into v_run;
  delete from tlc_learning.mission_offers where student_id = auth.uid();
  return tlc_learning.mission_run_json(v_run);
end;
$$;

-- Программы ученика для сдачи миссии: только его собственные, новые первыми.
create or replace function public.tlc_mission_programs()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', p.project_id, 'name', p.value ->> 'name', 'hub', p.value ->> 'hub') order by p.changed desc)
    from (
      select project_id, value, coalesce(value ->> 'updatedAt', value ->> 'createdAt') as changed
      from public.account_projects
      where user_id = auth.uid() and value is not null
      order by changed desc
      limit 30
    ) p
  ), '[]'::jsonb);
end;
$$;

-- Сдать миссию: программа (её название, набор и число блоков копируются) и/или пара слов о роботе. Нужно хотя бы одно.
drop function if exists public.tlc_mission_submit();
create or replace function public.tlc_mission_submit(p_project text default null, p_note text default null)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_note text := trim(coalesce(p_note, ''));
  v_value jsonb;
  v_run tlc_learning.mission_runs;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if char_length(v_note) > 200 then raise exception 'note too long' using errcode = '22023'; end if;
  if nullif(p_project, '') is not null then
    select a.value into v_value from public.account_projects a
    where a.user_id = auth.uid() and a.project_id = p_project and a.value is not null;
    if v_value is null then raise exception 'program not found' using errcode = '22023'; end if;
  elsif v_note = '' then
    raise exception 'empty submission' using errcode = '22023';
  end if;
  update tlc_learning.mission_runs
  set status = 'submitted', submitted_at = now(), note = v_note,
      project_id = nullif(p_project, ''),
      project_name = v_value ->> 'name',
      project_hub = v_value ->> 'hub',
      project_blocks = case
        when v_value is null then null
        when jsonb_typeof(v_value -> 'workspace' -> 'sheets') = 'array' then (
          select coalesce(sum(jsonb_array_length(s -> 'blocks')), 0)::integer
          from jsonb_array_elements(v_value -> 'workspace' -> 'sheets') s
          where jsonb_typeof(s -> 'blocks') = 'array'
        )
        when jsonb_typeof(v_value -> 'workspace' -> 'blocks') = 'array' then jsonb_array_length(v_value -> 'workspace' -> 'blocks')
        else 0
      end
  where student_id = auth.uid() and status = 'active'
  returning * into v_run;
  if v_run.id is null then raise exception 'no active mission' using errcode = '22023'; end if;
  return tlc_learning.mission_run_json(v_run);
end;
$$;

-- Сменить миссию, пока она не сдана: раз в день. Миссия остаётся в журнале брошенной, карты тянутся заново.
create or replace function public.tlc_mission_cancel()
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if tlc_learning.mission_swapped_today(auth.uid()) then
    raise exception 'mission swap used' using errcode = '55000';
  end if;
  update tlc_learning.mission_runs set status = 'dropped', dropped_at = now()
  where student_id = auth.uid() and status = 'active';
  if not found then raise exception 'no active mission' using errcode = '22023'; end if;
end;
$$;

-- Миссии учеников преподавателя: сданные первыми, потом в работе, потом последние оценённые. Брошенные не видны.
create or replace function public.tlc_teacher_mission_runs()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform tlc_learning.class_teacher_scope();
  return coalesce((
    select jsonb_agg(tlc_learning.mission_run_json(r) || jsonb_build_object('student_id', r.student_id, 'nickname', t.nickname)
      order by (r.status = 'submitted') desc, (r.status = 'active') desc, coalesce(r.graded_at, r.submitted_at, r.spun_at) desc)
    from (
      select * from tlc_learning.mission_runs
      where student_id in (select s.student_id from tlc_learning.class_teachable_students() s)
        and status <> 'dropped'
        and (status <> 'graded' or graded_at > now() - interval '30 days')
      order by spun_at desc
      limit 200
    ) r
    join tlc_learning.class_teachable_students() t on t.student_id = r.student_id
  ), '[]'::jsonb);
end;
$$;

revoke all on function tlc_learning.mission_deck(uuid) from public, anon, authenticated;
revoke all on function tlc_learning.mission_offer_json(jsonb) from public, anon, authenticated;
revoke all on function tlc_learning.mission_run_json(tlc_learning.mission_runs) from public, anon, authenticated;
revoke all on function tlc_learning.mission_swapped_today(uuid) from public, anon, authenticated;
revoke all on function public.tlc_mission_current() from public, anon;
revoke all on function public.tlc_mission_draw() from public, anon;
revoke all on function public.tlc_mission_pick(integer) from public, anon;
revoke all on function public.tlc_mission_programs() from public, anon;
revoke all on function public.tlc_mission_submit(text, text) from public, anon;
revoke all on function public.tlc_mission_cancel() from public, anon;
revoke all on function public.tlc_teacher_mission_runs() from public, anon;
grant execute on function public.tlc_mission_current() to authenticated;
grant execute on function public.tlc_mission_draw() to authenticated;
grant execute on function public.tlc_mission_pick(integer) to authenticated;
grant execute on function public.tlc_mission_programs() to authenticated;
grant execute on function public.tlc_mission_submit(text, text) to authenticated;
grant execute on function public.tlc_mission_cancel() to authenticated;
grant execute on function public.tlc_teacher_mission_runs() to authenticated;

commit;
