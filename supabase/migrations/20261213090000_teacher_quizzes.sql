-- Квизы преподавателя: свои вопросы с вариантами ответа и очками, как в Kahoot.
-- Преподаватель собирает квиз, правит вопросы и очки (1–10 за вопрос) и открывает его своим ученикам.
-- Ученик проходит открытый квиз в начале урока, каждый вопрос один раз. Верный ответ даёт очки «Знания»:
-- они пишутся в тот же журнал knowledge_log, поэтому идут в общую копилку ранга, на страницу «Класс» и в сезоны.
-- Правильный ответ ученику до ответа не отдаётся, его проверяет tlc_teacher_quiz_answer.
-- Удалённые вопросы и квизы только скрываются (archived_at): заработанные учениками очки остаются.
begin;

create table if not exists tlc_learning.teacher_quizzes (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete cascade,
  org_id uuid not null references tlc_billing.organizations(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  is_open boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists teacher_quizzes_teacher on tlc_learning.teacher_quizzes (teacher_id) where archived_at is null;
create index if not exists teacher_quizzes_open on tlc_learning.teacher_quizzes (org_id) where is_open and archived_at is null;

create table if not exists tlc_learning.teacher_quiz_questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references tlc_learning.teacher_quizzes(id) on delete cascade,
  position integer not null default 0,
  prompt text not null check (char_length(prompt) between 1 and 500),
  options text[] not null check (cardinality(options) between 2 and 6),
  correct text not null,
  explanation text check (explanation is null or char_length(explanation) <= 500),
  points integer not null default 1 check (points between 1 and 10),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint teacher_question_correct_in_options check (correct = any (options))
);
create index if not exists teacher_quiz_questions_quiz on tlc_learning.teacher_quiz_questions (quiz_id, position);

alter table tlc_learning.teacher_quizzes enable row level security;
alter table tlc_learning.teacher_quiz_questions enable row level security;
revoke all on tlc_learning.teacher_quizzes, tlc_learning.teacher_quiz_questions from anon, authenticated;

-- Ответы на вопросы квиза живут в общем журнале «Знания»: у строки либо вопрос теста, либо вопрос квиза.
alter table tlc_learning.knowledge_log alter column question_id drop not null;
alter table tlc_learning.knowledge_log
  add column if not exists teacher_question_id uuid references tlc_learning.teacher_quiz_questions(id) on delete cascade;
alter table tlc_learning.knowledge_log drop constraint if exists knowledge_log_one_source;
alter table tlc_learning.knowledge_log
  add constraint knowledge_log_one_source check ((question_id is null) <> (teacher_question_id is null));
-- Каждый вопрос квиза ученик проходит один раз.
create unique index if not exists knowledge_log_teacher_once
  on tlc_learning.knowledge_log (student_id, teacher_question_id) where teacher_question_id is not null;

-- Дневной лимит теста (четыре вопроса в сутки) считает только вопросы теста, квиз его не тратит.
create or replace function tlc_learning.knowledge_today(p_student uuid)
returns table (answered integer, points integer)
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer, coalesce(sum(l.points), 0)::integer
  from tlc_learning.knowledge_log l
  where l.student_id = p_student
    and l.question_id is not null
    and l.answered_at >= (date_trunc('day', now() at time zone 'Asia/Almaty') at time zone 'Asia/Almaty');
$$;

-- Квиз этого преподавателя (не удалённый). Чужой квиз — та же ошибка, что и несуществующий.
create or replace function tlc_learning.require_own_quiz(p_quiz uuid)
returns tlc_learning.teacher_quizzes
language plpgsql stable security definer set search_path = ''
as $$
declare
  q tlc_learning.teacher_quizzes;
begin
  select * into q from tlc_learning.teacher_quizzes
  where id = p_quiz and teacher_id = auth.uid() and archived_at is null;
  if not found then raise exception 'quiz not found' using errcode = '22023'; end if;
  return q;
end;
$$;

-- Видит ли ученик квиз: то же правило, что у «Учеников» (class_teachable_students), только со стороны ученика.
-- Администратор школы и преподаватель на Plus ведут всех учеников школы, на Pro — только учеников своих групп.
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
  );
$$;

create or replace function tlc_learning.clean_quiz_options(p_options text[])
returns text[]
language plpgsql immutable set search_path = ''
as $$
declare
  v_out text[] := array[]::text[];
  v_item text;
begin
  foreach v_item in array coalesce(p_options, array[]::text[]) loop
    v_item := trim(coalesce(v_item, ''));
    if v_item = '' then continue; end if;
    if char_length(v_item) > 160 then raise exception 'option too long' using errcode = '22023'; end if;
    if v_item = any (v_out) then raise exception 'duplicate option' using errcode = '22023'; end if;
    v_out := v_out || v_item;
  end loop;
  return v_out;
end;
$$;

-- Квизы преподавателя с вопросами (вместе с правильными ответами) и сколько учеников уже ответили.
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
      'updated_at', q.updated_at,
      'students_answered', (
        select count(distinct l.student_id)
        from tlc_learning.knowledge_log l
        join tlc_learning.teacher_quiz_questions qq on qq.id = l.teacher_question_id
        where qq.quiz_id = q.id
      ),
      'questions', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', qq.id,
          'prompt', qq.prompt,
          'options', to_jsonb(qq.options),
          'correct', qq.correct,
          'explanation', qq.explanation,
          'points', qq.points,
          'answered', (select count(*) from tlc_learning.knowledge_log l where l.teacher_question_id = qq.id),
          'answered_right', (select count(*) from tlc_learning.knowledge_log l where l.teacher_question_id = qq.id and l.correct)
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

-- Создать квиз (p_quiz пустой) или изменить название и открыт ли он ученикам.
create or replace function public.tlc_teacher_quiz_save(p_quiz uuid, p_title text, p_is_open boolean default false)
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

  if p_quiz is null then
    insert into tlc_learning.teacher_quizzes (teacher_id, org_id, title, is_open)
    values (auth.uid(), v_scope.org_id, v_title, coalesce(p_is_open, false))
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
  set title = v_title, is_open = coalesce(p_is_open, false), updated_at = now()
  where id = p_quiz;
  return p_quiz;
end;
$$;

create or replace function public.tlc_teacher_quiz_delete(p_quiz uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform tlc_learning.class_teacher_scope();
  perform tlc_learning.require_own_quiz(p_quiz);
  update tlc_learning.teacher_quizzes set archived_at = now(), is_open = false, updated_at = now() where id = p_quiz;
end;
$$;

-- Создать вопрос (p_question пустой) или изменить его. Очки — от 1 до 10.
create or replace function public.tlc_teacher_question_save(
  p_question uuid,
  p_quiz uuid,
  p_prompt text,
  p_options text[],
  p_correct text,
  p_explanation text default null,
  p_points integer default 1
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_prompt text := trim(coalesce(p_prompt, ''));
  v_options text[] := tlc_learning.clean_quiz_options(p_options);
  v_correct text := trim(coalesce(p_correct, ''));
  v_explanation text := nullif(trim(coalesce(p_explanation, '')), '');
  v_quiz uuid := p_quiz;
  v_id uuid;
begin
  perform tlc_learning.class_teacher_scope();
  if p_question is not null then
    select qq.quiz_id into v_quiz from tlc_learning.teacher_quiz_questions qq
    where qq.id = p_question and qq.archived_at is null;
    if not found then raise exception 'question not found' using errcode = '22023'; end if;
  end if;
  perform tlc_learning.require_own_quiz(v_quiz);

  if char_length(v_prompt) not between 1 and 500 then raise exception 'invalid prompt' using errcode = '22023'; end if;
  if cardinality(v_options) not between 2 and 6 then raise exception 'two to six options required' using errcode = '22023'; end if;
  if not (v_correct = any (v_options)) then raise exception 'correct option required' using errcode = '22023'; end if;
  if v_explanation is not null and char_length(v_explanation) > 500 then raise exception 'explanation too long' using errcode = '22023'; end if;
  if p_points is null or p_points not between 1 and 10 then raise exception 'invalid points' using errcode = '22023'; end if;

  if p_question is null then
    insert into tlc_learning.teacher_quiz_questions (quiz_id, position, prompt, options, correct, explanation, points)
    values (
      v_quiz,
      coalesce((select max(position) + 1 from tlc_learning.teacher_quiz_questions where quiz_id = v_quiz), 0),
      v_prompt, v_options, v_correct, v_explanation, p_points
    )
    returning id into v_id;
  else
    update tlc_learning.teacher_quiz_questions
    set prompt = v_prompt, options = v_options, correct = v_correct, explanation = v_explanation,
        points = p_points, updated_at = now()
    where id = p_question
    returning id into v_id;
  end if;
  update tlc_learning.teacher_quizzes set updated_at = now() where id = v_quiz;
  return v_id;
end;
$$;

-- Удалить вопрос: он скрывается, очки, которые ученики уже получили, остаются. Квиз без вопросов закрывается.
create or replace function public.tlc_teacher_question_delete(p_question uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_quiz uuid;
begin
  perform tlc_learning.class_teacher_scope();
  select qq.quiz_id into v_quiz from tlc_learning.teacher_quiz_questions qq
  where qq.id = p_question and qq.archived_at is null;
  if not found then raise exception 'question not found' using errcode = '22023'; end if;
  perform tlc_learning.require_own_quiz(v_quiz);
  update tlc_learning.teacher_quiz_questions set archived_at = now(), updated_at = now() where id = p_question;
  update tlc_learning.teacher_quizzes
  set updated_at = now(),
      is_open = is_open and exists (select 1 from tlc_learning.teacher_quiz_questions where quiz_id = v_quiz and archived_at is null)
  where id = v_quiz;
end;
$$;

-- Открытый квиз для ученика: самый старый из открытых, где остались вопросы без ответа.
-- Правильные ответы не отдаются, варианты перемешаны. Нет квиза — {"quiz": null}.
create or replace function public.tlc_teacher_quiz_for_me()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_quiz tlc_learning.teacher_quizzes;
  v_teacher text;
begin
  if v_uid is null then raise exception 'authentication required' using errcode = '42501'; end if;

  select q.* into v_quiz
  from tlc_learning.teacher_quizzes q
  join tlc_billing.org_members sm on sm.org_id = q.org_id and sm.user_id = v_uid and sm.status = 'active' and sm.org_role = 'student'
  where q.is_open and q.archived_at is null
    and tlc_learning.teacher_quiz_visible(q.id, v_uid)
    and exists (
      select 1 from tlc_learning.teacher_quiz_questions qq
      where qq.quiz_id = q.id and qq.archived_at is null
        and not exists (select 1 from tlc_learning.knowledge_log l where l.student_id = v_uid and l.teacher_question_id = qq.id)
    )
  order by q.updated_at asc
  limit 1;
  if not found then return jsonb_build_object('quiz', null); end if;

  select p.nickname into v_teacher from public.profiles p where p.id = v_quiz.teacher_id;

  return jsonb_build_object(
    'quiz', jsonb_build_object('id', v_quiz.id, 'title', v_quiz.title, 'teacher', coalesce(v_teacher, '')),
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', qq.id, 'prompt', qq.prompt, 'points', qq.points,
        'options', (select jsonb_agg(o order by random()) from unnest(qq.options) as o)
      ) order by qq.position, qq.created_at)
      from tlc_learning.teacher_quiz_questions qq
      where qq.quiz_id = v_quiz.id and qq.archived_at is null
        and not exists (select 1 from tlc_learning.knowledge_log l where l.student_id = v_uid and l.teacher_question_id = qq.id)
    ), '[]'::jsonb)
  );
end;
$$;

-- Ответ ученика на вопрос квиза: один раз, верный ответ даёт очки вопроса в «Знание».
create or replace function public.tlc_teacher_quiz_answer(p_question uuid, p_choice text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  qq tlc_learning.teacher_quiz_questions;
  v_correct boolean;
  v_award integer;
begin
  if v_uid is null then raise exception 'authentication required' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext(v_uid::text));

  select * into qq from tlc_learning.teacher_quiz_questions where id = p_question and archived_at is null;
  if not found or not tlc_learning.teacher_quiz_visible(qq.quiz_id, v_uid) then
    raise exception 'question not found' using errcode = '22023';
  end if;
  if exists (select 1 from tlc_learning.knowledge_log l where l.student_id = v_uid and l.teacher_question_id = p_question) then
    raise exception 'question already answered' using errcode = '22023';
  end if;

  v_correct := p_choice is not distinct from qq.correct;
  v_award := case when v_correct then qq.points else 0 end;
  insert into tlc_learning.knowledge_log (student_id, teacher_question_id, correct, points)
  values (v_uid, p_question, v_correct, v_award);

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

revoke all on function tlc_learning.require_own_quiz(uuid) from public, anon, authenticated;
revoke all on function tlc_learning.teacher_quiz_visible(uuid, uuid) from public, anon, authenticated;
revoke all on function tlc_learning.clean_quiz_options(text[]) from public, anon, authenticated;
revoke all on function public.tlc_teacher_quizzes() from public, anon;
revoke all on function public.tlc_teacher_quiz_save(uuid, text, boolean) from public, anon;
revoke all on function public.tlc_teacher_quiz_delete(uuid) from public, anon;
revoke all on function public.tlc_teacher_question_save(uuid, uuid, text, text[], text, text, integer) from public, anon;
revoke all on function public.tlc_teacher_question_delete(uuid) from public, anon;
revoke all on function public.tlc_teacher_quiz_for_me() from public, anon;
revoke all on function public.tlc_teacher_quiz_answer(uuid, text) from public, anon;
grant execute on function public.tlc_teacher_quizzes() to authenticated;
grant execute on function public.tlc_teacher_quiz_save(uuid, text, boolean) to authenticated;
grant execute on function public.tlc_teacher_quiz_delete(uuid) to authenticated;
grant execute on function public.tlc_teacher_question_save(uuid, uuid, text, text[], text, text, integer) to authenticated;
grant execute on function public.tlc_teacher_question_delete(uuid) to authenticated;
grant execute on function public.tlc_teacher_quiz_for_me() to authenticated;
grant execute on function public.tlc_teacher_quiz_answer(uuid, text) to authenticated;

commit;
