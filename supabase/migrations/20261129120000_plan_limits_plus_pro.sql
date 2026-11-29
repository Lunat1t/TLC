-- Лимиты тарифов: Plus (school_mini) — 1 учитель и 10 учеников, Pro (school_pro) — 5 учителей и 50 учеников.
-- Раньше было 1/30 и 25/300. Меняем число в функции, которая создаёт и обновляет школу при оплате,
-- и подтягиваем уже созданные школы, если в них не больше людей, чем разрешает новый лимит.
-- Школу, где людей больше нового лимита, не трогаем: никого нельзя лишить места молча.

begin;

create or replace function tlc_billing.apply_billing_event(
  p_provider text,
  p_event_id text,
  p_event_type text,
  p_payload jsonb,
  p_user_id uuid,
  p_plan text,
  p_status text,
  p_external_id text,
  p_amount_kzt integer,
  p_period_end timestamptz,
  p_org_name text default null
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_inserted integer := 0;
  v_subject_type text;
  v_subject_id uuid;
  v_org_id uuid;
  v_sub_id uuid;
  v_org_title text := coalesce(nullif(trim(coalesce(p_org_name, '')), ''), 'Школа Brick Studio');
  v_teacher_limit integer;
  v_student_limit integer;
  v_profile_role text;
begin
  select p.role into v_profile_role from public.profiles p where p.id = p_user_id;
  if p_plan = 'solo' and coalesce(v_profile_role, '') <> 'student' and not exists (select 1 from public.instruction_admins a where a.user_id = p_user_id) then
    raise exception 'solo_requires_student_role' using errcode = '42501';
  end if;
  if p_plan in ('school_mini', 'school_pro') and coalesce(v_profile_role, '') <> 'teacher' and not exists (select 1 from public.instruction_admins a where a.user_id = p_user_id) then
    raise exception 'school_requires_teacher_role' using errcode = '42501';
  end if;

  insert into tlc_billing.billing_events (provider, event_id, event_type, payload)
  values (p_provider, p_event_id, p_event_type, coalesce(p_payload, '{}'::jsonb))
  on conflict (provider, event_id) do nothing;

  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return jsonb_build_object('duplicate', true);
  end if;

  if p_plan = 'solo' then
    v_subject_type := 'user';
    v_subject_id := p_user_id;
  elsif p_plan in ('school_mini', 'school_pro') then
    v_subject_type := 'org';
    v_teacher_limit := case when p_plan = 'school_mini' then 1 else 5 end;
    v_student_limit := case when p_plan = 'school_mini' then 10 else 50 end;

    select o.id into v_org_id
    from tlc_billing.organizations o
    where o.owner_id = p_user_id
    order by o.created_at asc
    limit 1;

    if v_org_id is null then
      insert into tlc_billing.organizations (name, plan, owner_id, teacher_limit, student_limit)
      values (left(v_org_title, 120), p_plan, p_user_id, v_teacher_limit, v_student_limit)
      returning id into v_org_id;

      insert into tlc_billing.org_groups (org_id, name, teacher_id, is_default)
      values (v_org_id, 'Основная группа', p_user_id, true);

      insert into tlc_billing.org_members (org_id, user_id, org_role, status)
      values (v_org_id, p_user_id, 'school_admin', 'active')
      on conflict (org_id, user_id) do update
        set org_role = 'school_admin', status = 'active', updated_at = now();
    else
      update tlc_billing.organizations
      set plan = p_plan,
          teacher_limit = v_teacher_limit,
          student_limit = v_student_limit,
          name = case when nullif(trim(coalesce(p_org_name, '')), '') is not null then left(v_org_title, 120) else name end,
          updated_at = now()
      where id = v_org_id;
    end if;

    v_subject_id := v_org_id;
  else
    raise exception 'invalid plan' using errcode = '22023';
  end if;

  insert into tlc_billing.subscriptions (
    subject_type, subject_id, plan, status, provider, external_id, amount_kzt, current_period_end, updated_at
  ) values (
    v_subject_type, v_subject_id, p_plan, p_status, p_provider, p_external_id, p_amount_kzt, p_period_end, now()
  )
  on conflict (subject_type, subject_id) do update set
    plan = excluded.plan,
    status = excluded.status,
    provider = excluded.provider,
    external_id = coalesce(excluded.external_id, tlc_billing.subscriptions.external_id),
    amount_kzt = coalesce(excluded.amount_kzt, tlc_billing.subscriptions.amount_kzt),
    current_period_end = coalesce(excluded.current_period_end, tlc_billing.subscriptions.current_period_end),
    updated_at = now()
  returning id into v_sub_id;

  return jsonb_build_object(
    'duplicate', false,
    'subscription_id', v_sub_id,
    'subject_type', v_subject_type,
    'subject_id', v_subject_id,
    'org_id', v_org_id,
    'plan', p_plan,
    'status', p_status
  );
end;
$$;


revoke all on function tlc_billing.apply_billing_event(text, text, text, jsonb, uuid, text, text, text, integer, timestamptz, text) from public, anon, authenticated;
grant execute on function tlc_billing.apply_billing_event(text, text, text, jsonb, uuid, text, text, text, integer, timestamptz, text) to service_role;

update tlc_billing.organizations o
set teacher_limit = case o.plan when 'school_mini' then 1 else 5 end,
    student_limit = case o.plan when 'school_mini' then 10 else 50 end,
    updated_at = now()
where o.plan in ('school_mini', 'school_pro')
  and (
    select count(*) from tlc_billing.org_members m
    where m.org_id = o.id and m.status = 'active' and m.org_role in ('teacher', 'school_admin')
  ) <= case o.plan when 'school_mini' then 1 else 5 end
  and (
    select count(*) from tlc_billing.org_members m
    where m.org_id = o.id and m.status = 'active' and m.org_role = 'student'
  ) <= case o.plan when 'school_mini' then 10 else 50 end;

commit;
