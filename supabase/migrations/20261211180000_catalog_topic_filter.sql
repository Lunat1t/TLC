-- Каталог ученика: фильтр по тегу выбирает карточки на стороне базы.
-- Раньше сервер просматривал только первые 300 карточек (15 страниц по 20) и фильтровал их сам,
-- поэтому при 576 карточках часть тегов показывала «Инструкции не найдены».
-- Новая функция не заменяет search_instruction_cards: старая остаётся для запросов без тега.
begin;

create or replace function public.search_instruction_cards_by_topic(
  p_topic text, p_kit text default null, p_query text default null,
  p_after_time timestamptz default null, p_after_id uuid default null, p_limit integer default 21
)
returns table(
  id uuid, slug text, title text, summary text, kit text, topics text[],
  cover_asset_id uuid, has_pdf boolean, published_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select i.id, i.slug, i.title, i.summary, i.kit, i.topics, i.cover_asset_id,
    document.source_file_id is not null, i.published_at
  from public.instructions i
  left join lateral (
    select a.source_file_id
    from public.instruction_assets a
    where a.instruction_id = i.id and a.kind = 'document'
      and a.source_provider = 'google_drive' and a.source_file_id is not null and a.is_current
    limit 1
  ) document on true
  where i.status = 'published'
    and p_topic = any (i.topics)
    and (p_kit is null or i.kit = p_kit)
    and (nullif(trim(p_query), '') is null or i.title ilike '%' || p_query || '%'
      or exists (select 1 from unnest(i.topics) topic where topic ilike '%' || p_query || '%'))
    and (p_after_time is null or (i.published_at, i.id) < (p_after_time, p_after_id))
  order by i.published_at desc, i.id desc
  limit least(greatest(p_limit, 1), 50);
$$;

revoke all on function public.search_instruction_cards_by_topic(text, text, text, timestamptz, uuid, integer) from public;
grant execute on function public.search_instruction_cards_by_topic(text, text, text, timestamptz, uuid, integer) to anon, authenticated, service_role;

commit;
