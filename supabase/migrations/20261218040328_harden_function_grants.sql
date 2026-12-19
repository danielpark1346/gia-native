do $$
declare f record;
  server_only text[] := array['add_notis','bump_badge','get_badge','bump_section','users_sections_total','users_noti_count','users_unread'];
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    if f.proname = any(server_only) then
      execute format('revoke execute on function %s from authenticated', f.sig);
    else
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
-- 로그인 전 문자 발송 기록만 비로그인 허용
grant execute on function public.log_sms_send(text, boolean) to anon;
-- 앞으로 만드는 함수도 기본으로 비로그인 실행 불가
alter default privileges in schema public revoke execute on functions from public, anon;
alter default privileges for role postgres in schema public revoke execute on functions from public, anon;

-- 가입 여부 확인: 본인(인증된 번호)만 조회 가능 → 남의 번호로 회원 여부 알아내기 차단
create or replace function public.phone_registered(p_phone text) returns json
language sql stable security definer set search_path = public as $$
  with me as (select regexp_replace(coalesce(phone,''),'\D','','g') ph from auth.users where id = auth.uid()),
       q as (select regexp_replace(coalesce(p_phone,''),'\D','','g') ph),
       ok as (select (select ph from me) <> '' and (
                (select ph from me) = (select ph from q)
             or (select ph from me) = '82' || ltrim((select ph from q), '0')) as v)
  select json_build_object(
    'registered', (select v from ok) and exists(select 1 from members where phone = (select ph from q)),
    'has_space',  (select v from ok) and exists(select 1 from members where phone = (select ph from q) and role = 'parent'))
$$;
revoke execute on function public.phone_registered(text) from public, anon;
grant execute on function public.phone_registered(text) to authenticated, service_role;

alter function public.ev_reset_notified() set search_path = public;
alter function public.bump_badge(uuid[]) set search_path = public;
alter function public.get_badge(uuid[]) set search_path = public;
alter function public.bump_section(uuid[], uuid, text) set search_path = public;
alter function public.users_sections_total(uuid[]) set search_path = public;
alter function public.add_notis(uuid[], uuid, text, text, text, text, text, text) set search_path = public;
alter function public.users_noti_count(uuid[]) set search_path = public;
