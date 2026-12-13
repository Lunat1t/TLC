-- Квизы преподавателя: «от ранга и выше» и случайные вопросы с повторением.
-- 1. Преподаватель выбирает минимальный ранг квиза, квиз видят ученики с этим рангом и выше.
--    По умолчанию 0 (Железо) — квиз видят все, как до этой миграции. Ученик золота видит и квизы железа–золота.
--    Ранг ученика считается так же, как в сезонах: очки роботов + очки «Знания», пороги rank_for_points.
-- 2. В начале урока ученик получает раунд до 5 случайных вопросов из всех видимых ему квизов: сначала новые.
--    Когда новых нет, раз в день приходит раунд повторения из уже пройденных вопросов
--    (отметка review в knowledge_log, очки — teacher_quiz_review_points, статистику преподавателя не меняет).
begin;

alter table tlc_learning.teacher_quizzes
  add column if not exists min_rank integer not null default 0;
alter table tlc_learning.teacher_quizzes drop constraint if exists teacher_quizzes_min_rank;
alter table tlc_learning.teacher_quizzes
  add constraint teacher_quizzes_min_rank check (min_rank between 0 and 7);

-- Ранг ученика по общей шкале (те же очки, что у tlc_season_start).
create or replace function tlc_learning.student_rank(p_student uuid)
returns integer
language sql stable security definer set search_path = ''
as $$
  select tlc_learning.rank_for_points((
    coalesce((
      select sum(case p.skill when 'mechanics' then c.mechanics_points when 'logic' then c.logic_points else c.creativity_points end)
      from tlc_learning.roadmap_card_progress p
      join tlc_learning.roadmap_cards c on c.id = p.card_id
      where p.student_id = p_student
    ), 0)
    + coalesce((select sum(l.points) from tlc_learning.knowledge_log l where l.student_id = p_student), 0)
  )::integer);
$$;

create or replace function tlc_learning.teacher_quiz_visible(p_quiz uuid, p_student uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from tlc_learning.teacher_quizzes q
    join tlc_billing.organizations o on o.id = q.org_id
    join tlc_billing.org_members tm on tm.org_id = q.org_id and tm.user_id = q.teacher_id
      and tm.status = 'active' and tm.org_role in ('school_admin', 'teacher')
    join tlc_billing.org_members sm on sm.org_id = q.org_id and sm.user_id = p_student
      and sm.status = 'active' and sm.org_role = 'student'
    left join tlc_billing.org_groups g on g.id = sm.group_id
    where q.id = p_quiz
      and q.is_open
      and q.archived_at is null
      and tlc_billing.has_active_subscription('org', q.org_id)
      and (tm.org_role = 'school_admin' or o.plan = 'school_mini' or g.teacher_id = q.teacher_id)
      and (q.min_rank = 0 or tlc_learning.student_rank(p_student) >= q.min_rank)
  );
$$;

-- Сохранение квиза с минимальным рангом. p_min_rank пустой — ранг не меняется (старые версии приложения
-- вызывают функцию с тремя аргументами); у нового квиза тогда 0.
drop function if exists public.tlc_teacher_quiz_save(uuid, text, boolean);
create or replace function public.tlc_teacher_quiz_save(
  p_quiz uuid,
  p_title text,
  p_is_open boolean default false,
  p_min_rank integer default null
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_scope record;
  v_title text := trim(coalesce(p_title, ''));
  v_id uuid;
begin
  select * into v_scope from tlc_learning.class_teacher_scope();
  if char_length(v_title) not between 1 and 120 then raise exception 'invalid title' using errcode = '22023'; end if;
  if p_min_rank is not null and p_min_rank not between 0 and 7 then raise exception 'invalid rank' using errcode = '22023'; end if;

  if p_quiz is null then
    insert into tlc_learning.teacher_quizzes (teacher_id, org_id, title, is_open, min_rank)
    values (auth.uid(), v_scope.org_id, v_title, coalesce(p_is_open, false), coalesce(p_min_rank, 0))
    returning id into v_id;
    return v_id;
  end if;

  perform tlc_learning.require_own_quiz(p_quiz);
  if coalesce(p_is_open, false) and not exists (
    select 1 from tlc_learning.teacher_quiz_questions where quiz_id = p_quiz and archived_at is null
  ) then
    raise exception 'quiz has no questions' using errcode = '22023';
  end if;
  update tlc_learning.teacher_quizzes
  set title = v_title,
      is_open = coalesce(p_is_open, false),
      min_rank = coalesce(p_min_rank, min_rank),
      updated_at = now()
  where id = p_quiz;
  return p_quiz;
end;
$$;

-- Список квизов преподавателя теперь отдаёт и min_rank.
create or replace function public.tlc_teacher_quizzes()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform tlc_learning.class_teacher_scope();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', q.id,
      'title', q.title,
      'is_open', q.is_open,
      'min_rank', q.min_rank,
      'updated_at', q.updated_at,
      'students_answered', (
        select count(distinct l.student_id)
        from tlc_learning.knowledge_log l
        join tlc_learning.teacher_quiz_questions qq on qq.id = l.teacher_question_id
        where qq.quiz_id = q.id and not l.review
      ),
      'questions', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', qq.id,
          'prompt', qq.prompt,
          'options', to_jsonb(qq.options),
          'correct', qq.correct,
          'explanation', qq.explanation,
          'points', qq.points,
          'answered', (select count(*) from tlc_learning.knowledge_log l where l.teacher_question_id = qq.id and not l.review),
          'answered_right', (select count(*) from tlc_learning.knowledge_log l where l.teacher_question_id = qq.id and l.correct and not l.review)
        ) order by qq.position, qq.created_at)
        from tlc_learning.teacher_quiz_questions qq
        where qq.quiz_id = q.id and qq.archived_at is null
      ), '[]'::jsonb)
    ) order by q.created_at desc)
    from tlc_learning.teacher_quizzes q
    where q.teacher_id = auth.uid() and q.archived_at is null
  ), '[]'::jsonb);
end;
$$;

revoke all on function tlc_learning.student_rank(uuid) from public, anon, authenticated;
revoke all on function public.tlc_teacher_quiz_save(uuid, text, boolean, integer) from public, anon;
grant execute on function public.tlc_teacher_quiz_save(uuid, text, boolean, integer) to authenticated;

-- Повторные ответы: строка журнала с review = true. Первый ответ на вопрос по-прежнему один.
alter table tlc_learning.knowledge_log add column if not exists review boolean not null default false;
drop index if exists tlc_learning.knowledge_log_teacher_once;
create unique index if not exists knowledge_log_teacher_once
  on tlc_learning.knowledge_log (student_id, teacher_question_id) where teacher_question_id is not null and not review;

-- Очки за верный ответ при повторении. Одно место, чтобы правило легко поменять.
create or replace function tlc_learning.teacher_quiz_review_points(p_points integer)
returns integer
language sql immutable set search_path = ''
as $$ select least(1, greatest(p_points, 0)); $$;

-- Сколько повторных ответов на вопросы квизов ученик дал сегодня (по Алматы).
create or replace function tlc_learning.teacher_review_today(p_student uuid)
returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer from tlc_learning.knowledge_log l
  where l.student_id = p_student and l.teacher_question_id is not null and l.review
    and l.answered_at >= (date_trunc('day', now() at time zone 'Asia/Almaty') at time zone 'Asia/Almaty');
$$;

-- Раунд для ученика: до 5 случайных вопросов из всех открытых квизов, которые он видит.
-- Сначала вопросы без ответа. Если их нет и сегодня повторения ещё не было — раунд повторения.
-- Правильные ответы не отдаются, варианты перемешаны. Нет вопросов — {"quiz": null}.
create or replace function public.tlc_teacher_quiz_for_me()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_review boolean := false;
  v_rows jsonb;
  v_quizzes integer;
  v_title text;
  v_teacher text;
begin
  if v_uid is null then raise exception 'authentication required' using errcode = '42501'; end if;

  with pool as (
    select qq.id, qq.prompt, qq.points, qq.options, q.id as quiz_id, q.title, q.teacher_id,
      exists (select 1 from tlc_learning.knowledge_log l where l.student_id = v_uid and l.teacher_question_id = qq.id and not l.review) as done
    from tlc_learning.teacher_quizzes q
    join tlc_billing.org_members sm on sm.org_id = q.org_id and sm.user_id = v_uid and sm.status = 'active' and sm.org_role = 'student'
    join tlc_learning.teacher_quiz_questions qq on qq.quiz_id = q.id and qq.archived_at is null
    where q.is_open and q.archived_at is null and tlc_learning.teacher_quiz_visible(q.id, v_uid)
  ),
  fresh as (select * from pool where not done order by random() limit 5)
  select coalesce(jsonb_agg(to_jsonb(f)), '[]'::jsonb) into v_rows from fresh f;

  if jsonb_array_length(v_rows) = 0 and tlc_learning.teacher_review_today(v_uid) = 0 then
    v_review := true;
    with pool as (
      select qq.id, qq.prompt, qq.points, qq.options, q.id as quiz_id, q.title, q.teacher_id
      from tlc_learning.teacher_quizzes q
      join tlc_billing.org_members sm on sm.org_id = q.org_id and sm.user_id = v_uid and sm.status = 'active' and sm.org_role = 'student'
      join tlc_learning.teacher_quiz_questions qq on qq.quiz_id = q.id and qq.archived_at is null
      where q.is_open and q.archived_at is null and tlc_learning.teacher_quiz_visible(q.id, v_uid)
        and exists (select 1 from tlc_learning.knowledge_log l where l.student_id = v_uid and l.teacher_question_id = qq.id and not l.review)
    ),
    picked as (select * from pool order by random() limit 5)
    select coalesce(jsonb_agg(to_jsonb(p)), '[]'::jsonb) into v_rows from picked p;
  end if;

  if jsonb_array_length(v_rows) = 0 then return jsonb_build_object('quiz', null); end if;

  select count(distinct r->>'quiz_id') into v_quizzes from jsonb_array_elements(v_rows) r;
  if v_quizzes = 1 then
    v_title := v_rows->0->>'title';
    select p.nickname into v_teacher from public.profiles p where p.id = (v_rows->0->>'teacher_id')::uuid;
  else
    v_title := 'Вопросы учителя';
  end if;
  if v_review then v_title := 'Повторение: ' || v_title; end if;

  return jsonb_build_object(
    'quiz', jsonb_build_object(
      'id', case when v_review then 'review' else 'round' end || '-' || to_char(now() at time zone 'Asia/Almaty', 'YYYY-MM-DD'),
      'title', v_title,
      'teacher', coalesce(v_teacher, ''),
      'review', v_review
    ),
    'questions', (
      select jsonb_agg(jsonb_build_object(
        'id', r->>'id',
        'prompt', r->>'prompt',
        'title', r->>'title',
        'review', v_review,
        'points', case when v_review then tlc_learning.teacher_quiz_review_points((r->>'points')::integer) else (r->>'points')::integer end,
        'options', (select jsonb_agg(o order by random()) from jsonb_array_elements_text(r->'options') as o)
      ))
      from jsonb_array_elements(v_rows) r
    )
  );
end;
$$;

-- Ответ ученика. Первый ответ — полные очки вопроса и попадает в статистику преподавателя.
-- Повторный — только если уже был первый, не чаще раза в день на вопрос и не больше 5 в день,
-- очки по teacher_quiz_review_points.
create or replace function public.tlc_teacher_quiz_answer(p_question uuid, p_choice text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  qq tlc_learning.teacher_quiz_questions;
  v_review boolean;
  v_correct boolean;
  v_award integer;
  v_day timestamptz := date_trunc('day', now() at time zone 'Asia/Almaty') at time zone 'Asia/Almaty';
begin
  if v_uid is null then raise exception 'authentication required' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext(v_uid::text));

  select * into qq from tlc_learning.teacher_quiz_questions where id = p_question and archived_at is null;
  if not found or not tlc_learning.teacher_quiz_visible(qq.quiz_id, v_uid) then
    raise exception 'question not found' using errcode = '22023';
  end if;

  v_review := exists (
    select 1 from tlc_learning.knowledge_log l where l.student_id = v_uid and l.teacher_question_id = p_question and not l.review
  );
  if v_review then
    if exists (
      select 1 from tlc_learning.knowledge_log l
      where l.student_id = v_uid and l.teacher_question_id = p_question and l.review and l.answered_at >= v_day
    ) or tlc_learning.teacher_review_today(v_uid) >= 5 then
      raise exception 'question already answered' using errcode = '22023';
    end if;
  end if;

  v_correct := p_choice is not distinct from qq.correct;
  v_award := case
    when not v_correct then 0
    when v_review then tlc_learning.teacher_quiz_review_points(qq.points)
    else qq.points end;
  insert into tlc_learning.knowledge_log (student_id, teacher_question_id, correct, points, review)
  values (v_uid, p_question, v_correct, v_award, v_review);

  return jsonb_build_object(
    'correct', v_correct,
    'correctAnswer', qq.correct,
    'explanation', qq.explanation,
    'points', v_award,
    'todayPoints', 0,
    'totalPoints', (select coalesce(sum(l.points), 0) from tlc_learning.knowledge_log l where l.student_id = v_uid)
  );
end;
$$;

revoke all on function tlc_learning.teacher_quiz_review_points(integer) from public, anon, authenticated;
revoke all on function tlc_learning.teacher_review_today(uuid) from public, anon, authenticated;

commit;
