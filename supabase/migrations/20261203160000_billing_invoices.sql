-- Оплата через CloudPayments: счёт на сервере и честная обработка неудачных платежей.
--
-- 1. Данные виджета (тариф, userId, AccountId) собираются в браузере и могут быть подменены.
--    Теперь /api/billing/checkout записывает счёт (кто, какой тариф, сколько), а уведомления
--    Check и Pay сверяются с ним. Подписку получает тот, кто оформил счёт, и только на его тариф.
-- 2. Неудачная оплата (fail) больше не меняет подписку: раньше она ставила past_due и отнимала
--    уже оплаченный доступ, а для школы — меняла тариф и лимиты организации.
-- 3. Отмена или возврат (cancel) закрывает подписку, только если это тот самый платёж,
--    который её оплатил.
-- 4. Повторная оплата того же тарифа до конца срока продлевает его, а не сжигает остаток дней.

begin;

create table if not exists tlc_billing.checkout_invoices (
  invoice_id text primary key check (invoice_id ~ '^bs-[0-9a-f-]{36}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan text not null check (plan in ('solo', 'school_mini', 'school_pro')),
  amount_kzt integer not null check (amount_kzt > 0),
  org_name text check (org_name is null or length(org_name) <= 120),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '1 day',
  paid_event_id text
);
create index if not exists checkout_invoices_user_idx on tlc_billing.checkout_invoices (user_id, created_at desc);
alter table tlc_billing.checkout_invoices enable row level security;
revoke all on tlc_billing.checkout_invoices from public, anon, authenticated;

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
  v_changed integer := 0;
begin
  if p_status not in ('active', 'past_due', 'canceled') then
    raise exception 'invalid status' using errcode = '22023';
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
  elsif p_plan in ('school_mini', 'school_pro') then
    v_subject_type := 'org';
  else
    raise exception 'invalid plan' using errcode = '22023';
  end if;

  -- Неудача или отмена: событие записано, организацию не создаём и не трогаем.
  if p_status <> 'active' then
    if v_subject_type = 'user' then
      v_subject_id := p_user_id;
    else
      select o.id into v_subject_id
      from tlc_billing.organizations o
      where o.owner_id = p_user_id
      order by o.created_at asc
      limit 1;
    end if;

    -- Неудачная попытка оплаты (past_due) не отнимает действующую подписку.
    if p_status = 'canceled' and v_subject_id is not null and p_external_id is not null then
      update tlc_billing.subscriptions s
      set status = 'canceled', updated_at = now()
      where s.subject_type = v_subject_type and s.subject_id = v_subject_id
        and s.external_id = p_external_id;
      get diagnostics v_changed = row_count;
    end if;

    return jsonb_build_object(
      'duplicate', false,
      'applied', v_changed > 0,
      'subject_type', v_subject_type,
      'subject_id', v_subject_id,
      'plan', p_plan,
      'status', p_status
    );
  end if;

  select p.role into v_profile_role from public.profiles p where p.id = p_user_id;
  if p_plan = 'solo' and coalesce(v_profile_role, '') <> 'student' and not exists (select 1 from public.instruction_admins a where a.user_id = p_user_id) then
    raise exception 'solo_requires_student_role' using errcode = '42501';
  end if;
  if p_plan in ('school_mini', 'school_pro') and coalesce(v_profile_role, '') <> 'teacher' and not exists (select 1 from public.instruction_admins a where a.user_id = p_user_id) then
    raise exception 'school_requires_teacher_role' using errcode = '42501';
  end if;

  if v_subject_type = 'user' then
    v_subject_id := p_user_id;
  else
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
    -- Тот же тариф ещё действует: новый срок добавляется к оставшемуся.
    current_period_end = case
      when tlc_billing.subscriptions.plan = excluded.plan
        and tlc_billing.subscriptions.status = 'active'
        and tlc_billing.subscriptions.current_period_end > now()
        and excluded.current_period_end is not null
      then tlc_billing.subscriptions.current_period_end + (excluded.current_period_end - now())
      else coalesce(excluded.current_period_end, tlc_billing.subscriptions.current_period_end)
    end,
    updated_at = now()
  returning id into v_sub_id;

  return jsonb_build_object(
    'duplicate', false,
    'applied', true,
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

-- Счёт создаёт сервер при оформлении (service_role).
create or replace function public.tlc_billing_create_invoice(
  p_invoice_id text,
  p_user_id uuid,
  p_plan text,
  p_amount_kzt integer,
  p_org_name text default null
)
returns void
language sql security definer set search_path = ''
as $$
  insert into tlc_billing.checkout_invoices (invoice_id, user_id, plan, amount_kzt, org_name)
  values (p_invoice_id, p_user_id, p_plan, p_amount_kzt, nullif(left(trim(coalesce(p_org_name, '')), 120), ''));
$$;

-- Счёт для проверки Check: только нужные поля, без персональных данных.
create or replace function public.tlc_billing_invoice(p_invoice_id text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'user_id', i.user_id,
    'plan', i.plan,
    'amount_kzt', i.amount_kzt,
    'expired', i.expires_at <= now(),
    'paid', i.paid_event_id is not null,
    'role', p.role
  )
  from tlc_billing.checkout_invoices i
  left join public.profiles p on p.id = i.user_id
  where i.invoice_id = p_invoice_id;
$$;

-- Применяет оплату по счёту: пользователь, тариф и название школы берутся из счёта, а не из виджета.
create or replace function public.tlc_billing_apply_invoice_payment(
  p_invoice_id text,
  p_event_id text,
  p_payload jsonb,
  p_external_id text,
  p_amount_kzt integer,
  p_period_end timestamptz
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_invoice tlc_billing.checkout_invoices%rowtype;
  v_result jsonb;
begin
  select * into v_invoice from tlc_billing.checkout_invoices where invoice_id = p_invoice_id for update;
  if not found then
    raise exception 'invoice_not_found' using errcode = 'P0002';
  end if;
  if v_invoice.amount_kzt <> p_amount_kzt then
    raise exception 'invoice_amount_mismatch' using errcode = '22023';
  end if;

  v_result := tlc_billing.apply_billing_event(
    'cloudpayments_kz', p_event_id, 'pay', p_payload,
    v_invoice.user_id, v_invoice.plan, 'active', p_external_id,
    v_invoice.amount_kzt, p_period_end, v_invoice.org_name
  );

  update tlc_billing.checkout_invoices
  set paid_event_id = coalesce(paid_event_id, p_event_id)
  where invoice_id = p_invoice_id;

  return v_result;
end;
$$;

revoke all on function public.tlc_billing_create_invoice(text, uuid, text, integer, text) from public, anon, authenticated;
grant execute on function public.tlc_billing_create_invoice(text, uuid, text, integer, text) to service_role;
revoke all on function public.tlc_billing_invoice(text) from public, anon, authenticated;
grant execute on function public.tlc_billing_invoice(text) to service_role;
revoke all on function public.tlc_billing_apply_invoice_payment(text, text, jsonb, text, integer, timestamptz) from public, anon, authenticated;
grant execute on function public.tlc_billing_apply_invoice_payment(text, text, jsonb, text, integer, timestamptz) to service_role;

commit;
