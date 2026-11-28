-- Доли рангов: вместо единых 70% каждый ранг имеет свою долю очков, которую нужно набрать,
-- чтобы открыть следующий. Доли растут с рангом: первые ранги проходятся быстро, старшие дольше.
-- При одном роботе в неделю и примерно 20 роботах на ранг путь до Прайма занимает около двух лет.
-- Доли в процентах от суммы очков ранга, по рангам 0..7 (Железо…Прайм): 30, 45, 60, 70, 75, 80, 85, 85.
-- Последняя доля не используется: за Праймом ранга нет. Те же числа лежат в RANK_UNLOCK_PERCENT
-- в src/lib/roadmap.ts, тест следит, чтобы они совпадали.
-- Сохранённые ранги учеников не снижаются: функция возвращает больший из сохранённого и расчётного.

begin;

create or replace function tlc_learning.compute_kit_rank(p_student_id uuid, p_kit text)
returns integer
language plpgsql stable set search_path = ''
as $$
declare
  v_percents integer[] := array[30, 45, 60, 70, 75, 80, 85, 85];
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
      v_threshold := v_threshold + ceil(v_tier_total * v_percents[v_r + 1] / 100.0)::integer;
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

commit;
