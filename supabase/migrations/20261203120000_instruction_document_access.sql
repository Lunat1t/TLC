-- Закрывает обход платного доступа к инструкциям.
-- published_instruction_drive_file() была открыта anon и authenticated: любой мог по slug
-- получить ID файла в Google Drive и скачать PDF без входа, подписки и ранга.
-- Теперь ID файла выдаёт только instruction_document_file(): она сама проверяет права
-- тем же правилом, что и сайт (tlc_instruction_access), или право публиковать карточки.
-- Каталогу нужен только признак наличия PDF — для него published_instruction_has_pdf().

begin;

create or replace function public.instruction_document_file(p_slug text)
returns text
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_access jsonb;
begin
  if auth.uid() is null then
    return null;
  end if;
  if not public.can_publish_instruction() then
    v_access := public.tlc_instruction_access(p_slug);
    if coalesce((v_access ->> 'allowed')::boolean, false) is not true then
      return null;
    end if;
  end if;
  return public.published_instruction_drive_file(p_slug);
end;
$$;

create or replace function public.published_instruction_has_pdf(p_slug text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.published_instruction_drive_file(p_slug) is not null;
$$;

revoke all on function public.published_instruction_drive_file(text) from public, anon, authenticated;
grant execute on function public.published_instruction_drive_file(text) to service_role;

revoke all on function public.instruction_document_file(text) from public, anon;
grant execute on function public.instruction_document_file(text) to authenticated, service_role;

revoke all on function public.published_instruction_has_pdf(text) from public;
grant execute on function public.published_instruction_has_pdf(text) to anon, authenticated, service_role;

commit;
