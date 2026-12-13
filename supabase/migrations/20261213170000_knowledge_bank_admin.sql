-- Правка вопросов теста «Знание» из окна «Квизы»: только администратор (public.is_instruction_admin()).
-- Список отдаёт вопросы вместе с верным ответом, сохранение меняет текст, ответы и очки.
-- Рисунок (`visual`) и id вопроса не трогаются, поэтому ответы учеников и повторения остаются.
-- Верный ответ хранится в базе первым в списке, как у остальных вопросов теста.
begin;

create or replace function public.tlc_knowledge_bank()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_instruction_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', q.id, 'concept', q.concept, 'rank', q.rank_index, 'prompt', q.prompt,
      'options', to_jsonb(q.options), 'correct', q.correct, 'points', q.points, 'visual', q.visual
    ) order by q.rank_index, q.created_at, q.id)
    from tlc_learning.knowledge_questions q
    where q.active
  ), '[]'::jsonb);
end;
$$;

create or replace function public.tlc_knowledge_bank_save(
  p_question uuid, p_prompt text, p_options text[], p_correct text, p_points integer
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_prompt text := trim(coalesce(p_prompt, ''));
  v_options text[] := tlc_learning.clean_quiz_options(p_options);
  v_correct text := trim(coalesce(p_correct, ''));
begin
  if not public.is_instruction_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if char_length(v_prompt) not between 1 and 500 then raise exception 'bad prompt' using errcode = '22023'; end if;
  if cardinality(v_options) not between 2 and 6 or not (v_correct = any (v_options)) then
    raise exception 'bad options' using errcode = '22023';
  end if;
  if p_points not between 1 and 10 then raise exception 'bad points' using errcode = '22023'; end if;
  update tlc_learning.knowledge_questions
  set prompt = v_prompt,
      options = array[v_correct] || array_remove(v_options, v_correct),
      correct = v_correct,
      points = p_points
  where id = p_question and active;
  if not found then raise exception 'question not found' using errcode = '22023'; end if;
end;
$$;

revoke all on function public.tlc_knowledge_bank() from public, anon;
revoke all on function public.tlc_knowledge_bank_save(uuid, text, text[], text, integer) from public, anon;
grant execute on function public.tlc_knowledge_bank() to authenticated;
grant execute on function public.tlc_knowledge_bank_save(uuid, text, text[], text, integer) to authenticated;

commit;
