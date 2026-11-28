-- Править карту роадмапа может только владелец (администратор инструкций).
-- Раньше любой преподаватель с активной подпиской School мог менять единую карту для всех школ.
-- Проверка require_roadmap_editor остаётся для чтения каталога и для зачётов ученикам
-- (поиск ученика, его прогресс, выставление навыка): преподаватели школ их используют.
-- Функции ниже повторяют последние версии, изменена только проверка прав.
-- Своя карта школы на высшем тарифе появится отдельной миграцией, она расширит эту проверку.

begin;

create or replace function tlc_learning.require_roadmap_map_editor()
returns void
language plpgsql stable set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_instruction_admin() then
    raise exception 'roadmap map editor required' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.tlc_roadmap_upsert_card(
  p_card_id uuid,
  p_kit text,
  p_rank_index integer,
  p_instruction_id uuid,
  p_title text default '',
  p_mechanics_points integer default 1,
  p_logic_points integer default 0,
  p_creativity_points integer default 0
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_title text := trim(coalesce(p_title, ''));
  v_existing tlc_learning.roadmap_cards;
  v_next_pos integer;
  v_id uuid;
begin
  perform tlc_learning.require_roadmap_map_editor();

  if p_kit is null or p_kit not in ('ev3', 'vex', 'spike') then
    raise exception 'invalid kit' using errcode = '22023';
  end if;
  if p_rank_index is null or p_rank_index not between 0 and 7 then
    raise exception 'invalid rank index' using errcode = '22023';
  end if;
  if char_length(v_title) > 160 then
    raise exception 'title too long' using errcode = '22023';
  end if;
  if p_mechanics_points is null or p_logic_points is null or p_creativity_points is null
    or p_mechanics_points not between 0 and 20
    or p_logic_points not between 0 and 20
    or p_creativity_points not between 0 and 20
    or (p_mechanics_points + p_logic_points + p_creativity_points) < 1 then
    raise exception 'invalid reward points' using errcode = '22023';
  end if;

  if p_instruction_id is not null and not exists (
    select 1 from public.instructions i where i.id = p_instruction_id and i.status = 'published'
  ) then
    raise exception 'published instruction required' using errcode = '22023';
  end if;
  if p_instruction_id is null and v_title = '' then
    raise exception 'instruction or title required' using errcode = '22023';
  end if;

  if p_card_id is null then
    select coalesce(max(c.position), -1) + 1 into v_next_pos
    from tlc_learning.roadmap_cards c
    where c.kit = p_kit and c.rank_index = p_rank_index;

    insert into tlc_learning.roadmap_cards (
      kit, rank_index, position, instruction_id, title,
      mechanics_points, logic_points, creativity_points, created_by
    ) values (
      p_kit, p_rank_index, v_next_pos, p_instruction_id, v_title,
      p_mechanics_points, p_logic_points, p_creativity_points, auth.uid()
    )
    returning id into v_id;
    return v_id;
  end if;

  select * into v_existing from tlc_learning.roadmap_cards where id = p_card_id for update;
  if not found then
    raise exception 'card not found' using errcode = '22023';
  end if;

  if v_existing.kit <> p_kit or v_existing.rank_index <> p_rank_index then
    select coalesce(max(c.position), -1) + 1 into v_next_pos
    from tlc_learning.roadmap_cards c
    where c.kit = p_kit and c.rank_index = p_rank_index;
  else
    v_next_pos := v_existing.position;
  end if;

  update tlc_learning.roadmap_cards
  set
    kit = p_kit,
    rank_index = p_rank_index,
    position = v_next_pos,
    instruction_id = p_instruction_id,
    title = v_title,
    mechanics_points = p_mechanics_points,
    logic_points = p_logic_points,
    creativity_points = p_creativity_points,
    updated_at = now()
  where id = p_card_id;

  return p_card_id;
end;
$$;

create or replace function public.tlc_roadmap_reorder_rank(
  p_kit text,
  p_rank_index integer,
  p_card_ids uuid[]
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_expected_count integer;
  v_supplied_count integer;
  v_matched_count integer;
begin
  perform tlc_learning.require_roadmap_map_editor();

  if p_kit is null or p_kit not in ('ev3', 'vex', 'spike') then
    raise exception 'invalid kit' using errcode = '22023';
  end if;
  if p_rank_index is null or p_rank_index not between 0 and 7 then
    raise exception 'invalid rank index' using errcode = '22023';
  end if;

  select count(*) into v_expected_count
  from tlc_learning.roadmap_cards
  where kit = p_kit and rank_index = p_rank_index;

  v_supplied_count := coalesce(array_length(p_card_ids, 1), 0);
  if v_expected_count <> v_supplied_count then
    raise exception 'card set mismatch' using errcode = '22023';
  end if;
  if v_expected_count = 0 then
    return;
  end if;

  select count(*) into v_matched_count
  from (select distinct unnest(p_card_ids) as id) u
  join tlc_learning.roadmap_cards c on c.id = u.id
  where c.kit = p_kit and c.rank_index = p_rank_index;

  if v_matched_count <> v_expected_count then
    raise exception 'card set mismatch' using errcode = '22023';
  end if;

  update tlc_learning.roadmap_cards c
  set position = ord.pos - 1, updated_at = now()
  from unnest(p_card_ids) with ordinality as ord(id, pos)
  where c.id = ord.id and c.kit = p_kit and c.rank_index = p_rank_index;
end;
$$;

create or replace function public.tlc_roadmap_delete_card(p_card_id uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  perform tlc_learning.require_roadmap_map_editor();
  delete from tlc_learning.roadmap_cards where id = p_card_id;
  return found;
end;
$$;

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
  perform tlc_learning.require_roadmap_map_editor();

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

commit;
