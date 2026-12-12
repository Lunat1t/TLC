-- Новый сезон: результаты учеников уходят в архив, очки и ранги начинаются с нуля.
-- Архив хранит очки, ранг и полный снимок (зачёты, ответы «Знания», прежние ранги по наборам).
-- Ранг на сайте считается только по очкам, поэтому после сезона у всех Железо без очков.
-- Функции работают только со своими учениками (tlc_can_teach_students).
begin;

create table if not exists tlc_learning.season_archive (
  id bigint generated always as identity primary key,
  season_label text not null check (char_length(season_label) between 1 and 60),
  student_id uuid not null references auth.users(id) on delete cascade,
  closed_by uuid references auth.users(id) on delete set null,
  closed_at timestamptz not null default now(),
  robot_points integer not null default 0,
  knowledge_points integer not null default 0,
  rank_index integer not null default 0 check (rank_index between 0 and 7),
  snapshot jsonb not null default '{}'::jsonb
);
create index if not exists season_archive_student_closed on tlc_learning.season_archive (student_id, closed_at desc);
alter table tlc_learning.season_archive enable row level security;
revoke all on tlc_learning.season_archive from anon, authenticated;

-- Те же пороги, что на ленте рангов (src/lib/rank-scale.ts).
create or replace function tlc_learning.rank_for_points(p_points integer)
returns integer
language sql immutable set search_path = ''
as $$
  select case
    when p_points >= 275 then 7 when p_points >= 230 then 6 when p_points >= 190 then 5
    when p_points >= 150 then 4 when p_points >= 110 then 3 when p_points >= 70 then 2
    when p_points >= 35 then 1 else 0 end;
$$;

create or replace function public.tlc_season_start(p_label text, p_student_ids uuid[])
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_label text := trim(coalesce(p_label, ''));
  v_id uuid;
  v_robots integer;
  v_know integer;
  v_count integer := 0;
begin
  if v_uid is null then raise exception 'authentication required' using errcode = '42501'; end if;
  if char_length(v_label) < 1 or char_length(v_label) > 60 then
    raise exception 'invalid season label' using errcode = '22023';
  end if;
  if not public.tlc_can_teach_students(p_student_ids) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  for v_id in select distinct x from unnest(p_student_ids) as x loop
    select coalesce(sum(case p.skill when 'mechanics' then c.mechanics_points when 'logic' then c.logic_points else c.creativity_points end), 0)::integer
      into v_robots
      from tlc_learning.roadmap_card_progress p
      join tlc_learning.roadmap_cards c on c.id = p.card_id
      where p.student_id = v_id;
    select coalesce(sum(l.points), 0)::integer into v_know from tlc_learning.knowledge_log l where l.student_id = v_id;

    insert into tlc_learning.season_archive (season_label, student_id, closed_by, robot_points, knowledge_points, rank_index, snapshot)
    values (
      v_label, v_id, v_uid, v_robots, v_know, tlc_learning.rank_for_points(v_robots + v_know),
      jsonb_build_object(
        'progress', (select coalesce(jsonb_agg(jsonb_build_object('card_id', p.card_id, 'skill', p.skill, 'confirmed_at', p.confirmed_at)), '[]'::jsonb)
                     from tlc_learning.roadmap_card_progress p where p.student_id = v_id),
        'knowledge', (select coalesce(jsonb_agg(jsonb_build_object('question_id', l.question_id, 'answered_at', l.answered_at, 'correct', l.correct, 'points', l.points)), '[]'::jsonb)
                      from tlc_learning.knowledge_log l where l.student_id = v_id),
        'kit_ranks', (select coalesce(jsonb_object_agg(k.kit, k.unlocked_rank), '{}'::jsonb)
                      from tlc_learning.roadmap_kit_ranks k where k.student_id = v_id)
      )
    );

    delete from tlc_learning.roadmap_card_progress where student_id = v_id;
    delete from tlc_learning.knowledge_log where student_id = v_id;
    delete from tlc_learning.knowledge_progress where student_id = v_id;
    delete from tlc_learning.roadmap_kit_ranks where student_id = v_id;
    v_count := v_count + 1;
  end loop;

  return jsonb_build_object('students', v_count, 'label', v_label);
end;
$$;

-- Прошлые сезоны учеников преподавателя, новые сверху.
create or replace function public.tlc_season_archive()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', a.id, 'label', a.season_label, 'student_id', a.student_id, 'nickname', t.nickname,
      'closed_at', a.closed_at, 'robot_points', a.robot_points, 'knowledge_points', a.knowledge_points, 'rank', a.rank_index
    ) order by a.closed_at desc, a.robot_points + a.knowledge_points desc)
    from tlc_learning.season_archive a
    join tlc_learning.class_teachable_students() t on t.student_id = a.student_id
  ), '[]'::jsonb);
end;
$$;

revoke all on function tlc_learning.rank_for_points(integer) from public, anon, authenticated;
revoke all on function public.tlc_season_start(text, uuid[]) from public, anon;
revoke all on function public.tlc_season_archive() from public, anon;
grant execute on function public.tlc_season_start(text, uuid[]) to authenticated;
grant execute on function public.tlc_season_archive() to authenticated;

commit;
