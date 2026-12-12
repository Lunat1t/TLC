-- QR-вход без административного ключа на сервере: пароль ученика ставит эта функция.
-- Она проверяет, что вызывающий ведёт всех перечисленных учеников (tlc_can_teach_students),
-- выдаёт каждому новый пароль из 12 знаков без похожих (0/O, 1/I/L), сохраняет его хэш bcrypt
-- в том же виде, что и сама система входа, и возвращает пароли один раз. Всё одной транзакцией:
-- при любой ошибке ни у одного ученика пароль не меняется.
begin;

create or replace function public.tlc_issue_student_qr(p_student_ids uuid[])
returns table (out_student_id uuid, out_login text, out_nickname text, out_password text)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  c_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_id uuid;
  v_pass text;
  v_bytes bytea;
  v_i integer;
  v_byte integer;
  v_login text;
  v_nick text;
begin
  if not public.tlc_can_teach_students(p_student_ids) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  for v_id in select distinct x from unnest(p_student_ids) as x loop
    select p.login, coalesce(nullif(p.nickname, ''), p.login) into v_login, v_nick
    from public.profiles p where p.id = v_id;
    if v_login is null then raise exception 'student_not_found' using errcode = '22023'; end if;
    if v_login !~ '^[A-Za-z][A-Za-z0-9_-]{0,31}$' then
      raise exception 'unsupported_login' using errcode = '22023';
    end if;

    -- 31 знак алфавита: байты от 248 и выше пропускаем, чтобы не было перекоса.
    v_pass := '';
    while length(v_pass) < 12 loop
      v_bytes := extensions.gen_random_bytes(48);
      for v_i in 0..47 loop
        v_byte := get_byte(v_bytes, v_i);
        if v_byte < 248 and length(v_pass) < 12 then
          v_pass := v_pass || substr(c_alphabet, 1 + (v_byte % 31), 1);
        end if;
      end loop;
    end loop;

    update auth.users
    set encrypted_password = extensions.crypt(v_pass, extensions.gen_salt('bf', 10)), updated_at = now()
    where id = v_id;
    if not found then raise exception 'student_not_found' using errcode = '22023'; end if;

    out_student_id := v_id;
    out_login := v_login;
    out_nickname := v_nick;
    out_password := v_pass;
    return next;
  end loop;
end;
$$;

revoke all on function public.tlc_issue_student_qr(uuid[]) from public, anon;
grant execute on function public.tlc_issue_student_qr(uuid[]) to authenticated;

commit;
