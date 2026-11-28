-- Восьмой ранг «Прайм»: номера рангов теперь 0..7. Сохранённые ранги не меняются.
-- Функции повторяют последние версии, изменена только верхняя граница ранга.

begin;

alter table tlc_learning.roadmap_cards
  drop constraint if exists roadmap_cards_rank_index_check,
  add constraint roadmap_cards_rank_index_check check (rank_index between 0 and 7);

alter table tlc_learning.roadmap_kit_ranks
  drop constraint if exists roadmap_kit_ranks_unlocked_rank_check,
  add constraint roadmap_kit_ranks_unlocked_rank_check check (unlocked_rank between 0 and 7);

create or replace function tlc_learning.compute_kit_rank(p_student_id uuid, p_kit text)
returns integer
language plpgsql stable set search_path = ''
as $$
declare
  v_total integer := 0;
  v_saved integer := 0;
  v_computed integer := 0;
  v_threshold integer := 0;
  v_can_reach boolean := true;
  v_r integer;
  v_count integer;
  v_tier_total integer;
begin
  select coalesce(sum(
    case p.skill
      when 'mechanics' then c.mechanics_points
      when 'logic' then c.logic_points
      when 'creativity' then c.creativity_points
      else 0
    end
  ), 0)
  into v_total
  from tlc_learning.roadmap_card_progress p
  join tlc_learning.roadmap_cards c on c.id = p.card_id
  left join public.instructions i on i.id = c.instruction_id
  where p.student_id = p_student_id
    and c.kit = p_kit
    and (c.instruction_id is null or i.status = 'published');

  for v_r in 0..7 loop
    select
      count(*),
      coalesce(sum(greatest(1, c.mechanics_points + c.logic_points + c.creativity_points)), 0)
    into v_count, v_tier_total
    from tlc_learning.roadmap_cards c
    left join public.instructions i on i.id = c.instruction_id
    where c.kit = p_kit
      and c.rank_index = v_r
      and (c.instruction_id is null or i.status = 'published');

    if v_r = 0 then
      v_can_reach := true;
    end if;

    if v_r > 0 then
      if v_can_reach and v_count > 0 and v_total >= v_threshold then
        v_computed := v_r;
      else
        v_can_reach := false;
      end if;
    end if;

    if v_can_reach and v_count > 0 and v_tier_total > 0 then
      v_threshold := v_threshold + ceil(v_tier_total * 0.7)::integer;
    else
      v_can_reach := false;
    end if;
  end loop;

  select coalesce(r.unlocked_rank, 0)
  into v_saved
  from tlc_learning.roadmap_kit_ranks r
  where r.student_id = p_student_id and r.kit = p_kit;

  return greatest(coalesce(v_saved, 0), v_computed);
end;
$$;

create or replace function public.tlc_roadmap_state(p_kit text default null)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_onboarding boolean;
  v_is_editor boolean;
  v_ent jsonb;
begin
  if v_user_id is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  if p_kit is not null and p_kit not in ('ev3', 'vex', 'spike') then
    raise exception 'invalid kit' using errcode = '22023';
  end if;

  select p.role, p.onboarding_complete into v_role, v_onboarding
  from public.profiles p where p.id = v_user_id;

  v_ent := tlc_billing.user_entitlements_row(v_user_id);
  if coalesce((v_ent ->> 'can_access_learning')::boolean, false) is not true then
    raise exception 'subscription_required' using errcode = '42501';
  end if;

  v_is_editor := coalesce((v_ent ->> 'can_manage_school')::boolean, false);
  if not v_is_editor and not (v_onboarding is true and v_role = 'student') then
    raise exception 'roadmap access denied' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'role', v_role,
    'is_editor', v_is_editor,
    'can_use_solo_check', coalesce((v_ent ->> 'can_use_solo_check')::boolean, false),
    'is_school_student', coalesce((v_ent ->> 'is_school_student')::boolean, false),
    'solo_checks', case when coalesce((v_ent ->> 'can_use_solo_check')::boolean, false) then tlc_learning.solo_checks_json() else '{}'::jsonb end,
    'cards', tlc_learning.roadmap_cards_json(p_kit),
    'progress', case when v_role = 'student' then tlc_learning.student_progress_json(v_user_id) else '{}'::jsonb end,
    'saved_ranks', case when v_role = 'student' then tlc_learning.student_saved_ranks_json(v_user_id) else jsonb_build_object('ev3', 7, 'vex', 7, 'spike', 7) end
  );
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
  perform tlc_learning.require_roadmap_editor();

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
  perform tlc_learning.require_roadmap_editor();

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

commit;
