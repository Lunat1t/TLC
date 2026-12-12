-- Очки «Знания» учеников преподавателя: для страницы «Ученики» и ленты класса.
-- Видны только ученики, которых вызывающий ведёт (то же правило, что в «Зачёте ученику»).
begin;

create or replace function public.tlc_class_knowledge()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'student_id', t.student_id,
      'points', coalesce((select sum(l.points) from tlc_learning.knowledge_log l where l.student_id = t.student_id), 0)::integer
    ))
    from tlc_learning.class_teachable_students() t
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.tlc_class_knowledge() from public, anon;
grant execute on function public.tlc_class_knowledge() to authenticated;

commit;
