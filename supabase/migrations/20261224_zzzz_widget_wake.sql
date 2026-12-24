-- 기록·타이머가 바뀌면 다른 폰의 홈 화면 위젯도 바로 새로 그리게 조용한 신호를 보냄 (알림은 안 뜸). 3일 안에 쓴 위젯만
create index if not exists widget_tokens_fam on public.widget_tokens (family_id) where revoked_at is null;
create or replace function public.widget_wake(p_family uuid) returns table (platform text, token text) language sql stable security definer set search_path to 'public' as $function$
  select distinct s.platform, s.native_token from widget_tokens w join push_subscriptions s on s.user_id = w.user_id and s.platform = w.platform
   where w.family_id = p_family and w.revoked_at is null and coalesce(w.last_used_at, w.created_at) > now() - interval '3 days' and s.native_token is not null limit 60;
$function$;
revoke all on function public.widget_wake(uuid) from public, anon, authenticated;
grant execute on function public.widget_wake(uuid) to service_role;
create or replace function private.live_ping(p_family uuid, p_baby uuid) returns void language plpgsql security definer set search_path to 'public' as $function$
begin
  if p_family is null or p_baby is null then return; end if;
  if not exists (select 1 from live_tokens where family_id = p_family and off_at is null)
     and not exists (select 1 from widget_tokens where family_id = p_family and revoked_at is null and coalesce(last_used_at, created_at) > now() - interval '3 days') then return; end if;
  if exists (select 1 from notify_queue where tbl = 'live' and done_at is null and claimed_at is null and record->>'baby_id' = p_baby::text and created_at > now() - interval '1 minute') then return; end if;
  insert into notify_queue (tbl, record, run_after) values ('live', jsonb_build_object('family_id', p_family, 'baby_id', p_baby), now());
  perform notify_kick_now();
exception when others then null;
end $function$;
