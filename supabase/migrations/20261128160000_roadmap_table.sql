-- Таблица роботов: число страниц инструкции и массовая расстановка карточек по рангам.
-- Применённые миграции не меняются: функция каталога заменяется новой версией с полем pages.

begin;

alter table public.instruction_assets
  add column if not exists page_count integer;

alter table public.instruction_assets
  drop constraint if exists instruction_assets_page_count_check,
  add constraint instruction_assets_page_count_check
    check (page_count is null or page_count between 1 and 5000);

-- Каталог учителя: те же поля, что раньше, плюс число страниц текущего PDF.
create or replace function public.tlc_roadmap_admin_catalog()
returns jsonb
language plpgsql stable security definer set search_path to ''
as $$
begin
  perform tlc_learning.require_roadmap_editor();
  return jsonb_build_object(
    'cards', tlc_learning.roadmap_cards_json(null),
    'instructions', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'id', i.id,
          'slug', i.slug,
          'title', i.title,
          'summary', i.summary,
          'kit', i.kit,
          'cover_asset_id', i.cover_asset_id,
          'has_pdf', exists (
            select 1 from public.instruction_assets a
            where a.instruction_id = i.id
              and a.kind = 'document'
              and a.is_current
              and a.source_file_id is not null
          ),
          'pages', (
            select max(a.page_count) from public.instruction_assets a
            where a.instruction_id = i.id
              and a.kind = 'document'
              and a.is_current
          )
        )
        order by i.published_at desc nulls last, i.title asc, i.id asc
      ), '[]'::jsonb)
      from public.instructions i
      where i.status = 'published'
    )
  );
end;
$$;

-- Массовая расстановка: p_items = [{instruction_id, rank_index|null, mechanics_points,
-- logic_points, creativity_points}]. rank_index = null убирает робота с карты.
-- Порядок в массиве задаёт порядок новых карточек внутри ранга. Карточку, по которой уже есть
-- зачёты учеников, функция не удаляет: зачёты пропали бы вместе с ней.
create or replace function public.tlc_roadmap_bulk_set(p_kit text, p_items jsonb)
returns jsonb
language plpgsql security definer set search_path to ''
as $$
declare
  v_item record;
  v_card tlc_learning.roadmap_cards;
  v_pos integer;
  v_saved integer := 0;
  v_removed integer := 0;
  v_skipped integer := 0;
begin
  perform tlc_learning.require_roadmap_editor();

  if p_kit is null or p_kit not in ('ev3', 'vex', 'spike') then
    raise exception 'invalid kit' using errcode = '22023';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'items array required' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) > 1000 then
    raise exception 'too many items' using errcode = '22023';
  end if;

  for v_item in
    select
      (e.value ->> 'instruction_id')::uuid as instruction_id,
      nullif(e.value ->> 'rank_index', '')::integer as rank_index,
      coalesce((e.value ->> 'mechanics_points')::integer, 0) as mechanics_points,
      coalesce((e.value ->> 'logic_points')::integer, 0) as logic_points,
      coalesce((e.value ->> 'creativity_points')::integer, 0) as creativity_points
    from jsonb_array_elements(p_items) with ordinality as e(value, ord)
    order by e.ord
  loop
    if not exists (
      select 1 from public.instructions i
      where i.id = v_item.instruction_id and i.status = 'published' and i.kit = p_kit
    ) then
      raise exception 'published instruction of this kit required' using errcode = '22023';
    end if;

    select * into v_card
    from tlc_learning.roadmap_cards c
    where c.kit = p_kit and c.instruction_id = v_item.instruction_id
    for update;

    if v_item.rank_index is null then
      if found then
        if exists (select 1 from tlc_learning.roadmap_card_progress p where p.card_id = v_card.id) then
          v_skipped := v_skipped + 1;
        else
          delete from tlc_learning.roadmap_cards where id = v_card.id;
          v_removed := v_removed + 1;
        end if;
      end if;
      continue;
    end if;

    if v_item.rank_index not between 0 and 7 then
      raise exception 'invalid rank index' using errcode = '22023';
    end if;
    if v_item.mechanics_points not between 0 and 20
      or v_item.logic_points not between 0 and 20
      or v_item.creativity_points not between 0 and 20
      or (v_item.mechanics_points + v_item.logic_points + v_item.creativity_points) < 1 then
      raise exception 'invalid reward points' using errcode = '22023';
    end if;

    if found then
      if v_card.rank_index <> v_item.rank_index then
        select coalesce(max(c.position), -1) + 1 into v_pos
        from tlc_learning.roadmap_cards c
        where c.kit = p_kit and c.rank_index = v_item.rank_index;
      else
        v_pos := v_card.position;
      end if;
      update tlc_learning.roadmap_cards
      set rank_index = v_item.rank_index,
          position = v_pos,
          mechanics_points = v_item.mechanics_points,
          logic_points = v_item.logic_points,
          creativity_points = v_item.creativity_points,
          updated_at = now()
      where id = v_card.id;
    else
      select coalesce(max(c.position), -1) + 1 into v_pos
      from tlc_learning.roadmap_cards c
      where c.kit = p_kit and c.rank_index = v_item.rank_index;
      insert into tlc_learning.roadmap_cards (
        kit, rank_index, position, instruction_id, title,
        mechanics_points, logic_points, creativity_points, created_by
      ) values (
        p_kit, v_item.rank_index, v_pos, v_item.instruction_id, '',
        v_item.mechanics_points, v_item.logic_points, v_item.creativity_points, auth.uid()
      );
    end if;
    v_saved := v_saved + 1;
  end loop;

  return jsonb_build_object('saved', v_saved, 'removed', v_removed, 'skipped_with_progress', v_skipped);
end;
$$;

revoke all on function public.tlc_roadmap_admin_catalog() from public, anon;
grant execute on function public.tlc_roadmap_admin_catalog() to authenticated;

revoke all on function public.tlc_roadmap_bulk_set(text, jsonb) from public, anon;
grant execute on function public.tlc_roadmap_bulk_set(text, jsonb) to authenticated;

commit;
