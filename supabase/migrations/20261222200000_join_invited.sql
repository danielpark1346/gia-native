-- 번호로 초대받은 사람은 초대코드 없이 들어오기 (어느 가족이든)
-- 전에는 코드가 없으면 지아네 초대만 찾았음 → 다른 가족이 번호로 초대한 사람은 '초대되지 않은 번호'로 막혔음
-- 본인 확인: 지금 로그인한 계정의 번호(문자 인증으로 만든 로그인)와 같은 번호여야 함
-- 여러 가족에 초대돼 있으면 한 곳만 들어감(전에 쓰던 가족 먼저, 그다음 최근 초대). 나머지는 앱 안 초대 알림으로 수락
create or replace function public.join_invited(p_phone text)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := auth.uid(); v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'); v_fid uuid; v_code text;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if left(v_phone, 2) = '82' then v_phone := '0' || ltrim(substr(v_phone, 3), '0'); end if;   -- +82 10… 로 넣어도 010… 으로 맞춤(아이폰 자동 입력)
  if v_phone = '' or not exists (select 1 from auth.users u where u.id = v_uid and u.phone_confirmed_at is not null
       and regexp_replace(coalesce(u.phone, ''), '\D', '', 'g') in (v_phone, '82' || ltrim(v_phone, '0'))) then
    raise exception 'phone_not_verified'; end if;
  select i.family_id, f.invite_code into v_fid, v_code
  from invites i join families f on f.id = i.family_id
  where i.phone = v_phone and coalesce(f.invite_code, '') <> ''
  order by exists (select 1 from members m where m.phone = v_phone and m.family_id = i.family_id) desc, i.created_at desc
  limit 1;
  if v_fid is null then raise exception 'not_invited'; end if;
  -- 로그인 자체가 문자 인증이므로 인증 기록을 새로 고침(인증 후 30분이 지나 다시 연 경우에도 이어서 들어가게)
  insert into phone_verifications (phone, code, verified, verified_at, expires_at)
  values (v_phone, '', true, now(), now() + interval '30 minutes')
  on conflict (phone) do update set verified = true, verified_at = now();
  return join_family(v_phone, v_code, null);
end $$;
revoke all on function public.join_invited(text) from public, anon;
grant execute on function public.join_invited(text) to authenticated;
