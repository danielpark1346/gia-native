create or replace function public.mark_phone_verified()
returns json
language plpgsql
security definer
set search_path to 'public'
as $$
declare v_uid uuid := auth.uid(); v_e164 text; v_phone text;
begin
  if v_uid is null then return json_build_object('ok', false, 'reason', 'no_session'); end if;
  select phone into v_e164 from auth.users where id = v_uid;
  if v_e164 is null or v_e164 = '' then return json_build_object('ok', false, 'reason', 'no_phone'); end if;
  v_phone := regexp_replace(v_e164, '\D', '', 'g');
  if left(v_phone, 2) = '82' then v_phone := '0' || substr(v_phone, 3); end if;
  insert into phone_verifications(phone, code, verified, verified_at, expires_at)
  values (v_phone, '', true, now(), now() + interval '30 minutes')
  on conflict (phone) do update set verified = true, verified_at = now();
  return json_build_object('ok', true, 'phone', v_phone);
end $$;
grant execute on function public.mark_phone_verified() to anon, authenticated;
