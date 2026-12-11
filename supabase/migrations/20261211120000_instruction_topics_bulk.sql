-- Раздел «Инструкции» учителя: теги меняются сразу у многих карточек (добавить, убрать, переименовать, слить).
-- Право то же, что у правки карточки: администратор или учитель школы с подпиской Pro.
begin;

create or replace function public.change_instruction_topics_admin(
  p_ids uuid[], p_add text[] default '{}', p_remove text[] default '{}'
)
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_add text[] := coalesce(p_add, '{}');
  v_remove text[] := coalesce(p_remove, '{}');
  v_count integer;
begin
  if auth.uid() is null or not public.can_publish_to_catalog() then
    raise exception 'teacher required' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_ids), 0) not between 1 and 1000
    or (cardinality(v_add) = 0 and cardinality(v_remove) = 0)
    or exists (select 1 from unnest(v_add || v_remove) t where length(t) not between 1 and 40) then
    raise exception 'invalid topic change' using errcode = '22023';
  end if;

  update public.instructions i
  set topics = coalesce((
    select array_agg(g.t order by g.o)
    from (
      select s.t, min(s.o) as o
      from (
        select u.t, u.o from unnest(coalesce(i.topics, '{}')) with ordinality as u(t, o)
        where not (u.t = any (v_remove))
        union all
        select a.t, 100000 + a.o from unnest(v_add) with ordinality as a(t, o)
      ) s
      group by s.t
    ) g
  ), '{}')
  where i.id = any (p_ids) and i.status = 'published';
  get diagnostics v_count = row_count;

  if exists (select 1 from public.instructions where id = any (p_ids) and cardinality(topics) > 12) then
    raise exception 'too many topics' using errcode = '23514';
  end if;
  return v_count;
end; $$;

revoke all on function public.change_instruction_topics_admin(uuid[], text[], text[]) from public, anon;
grant execute on function public.change_instruction_topics_admin(uuid[], text[], text[]) to authenticated;

commit;
