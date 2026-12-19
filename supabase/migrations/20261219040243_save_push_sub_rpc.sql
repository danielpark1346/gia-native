-- 알림 구독 저장: 같은 기기(endpoint)를 다른 계정·다른 가족에서 쓰던 기록이 있으면 지금 로그인한 사람 것으로 넘겨받음
-- (예전: upsert가 남의 행을 못 고쳐서 403 → 알림 켜기 실패)
create or replace function public.save_push_sub(p_endpoint text, p_p256dh text default null, p_auth text default null,
  p_native_token text default null, p_platform text default null, p_prefs jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path to 'public' as $f$
declare uid uuid := auth.uid(); fam uuid := my_family();
begin
  if uid is null or p_endpoint is null or length(p_endpoint) > 2000 then raise exception 'not allowed'; end if;
  if not exists (select 1 from members where user_id = uid) then raise exception 'not a member'; end if;
  insert into push_subscriptions as s (endpoint, user_id, family_id, p256dh, auth, native_token, platform,
    notify_feed, notify_log, notify_msg, notify_cmt, notify_post, notify_cal, notify_story, notify_news)
  values (p_endpoint, uid, fam, p_p256dh, p_auth, p_native_token, p_platform,
    coalesce((p_prefs->>'feed')::boolean, false), coalesce((p_prefs->>'log')::boolean, true), coalesce((p_prefs->>'msg')::boolean, true),
    coalesce((p_prefs->>'cmt')::boolean, true), coalesce((p_prefs->>'post')::boolean, true), coalesce((p_prefs->>'cal')::boolean, true),
    coalesce((p_prefs->>'story')::boolean, true), coalesce((p_prefs->>'news')::boolean, true))
  on conflict (endpoint) do update set user_id = excluded.user_id, family_id = coalesce(excluded.family_id, s.family_id),
    p256dh = coalesce(excluded.p256dh, s.p256dh), auth = coalesce(excluded.auth, s.auth),
    native_token = coalesce(excluded.native_token, s.native_token), platform = coalesce(excluded.platform, s.platform),
    notify_feed = excluded.notify_feed, notify_log = excluded.notify_log, notify_msg = excluded.notify_msg, notify_cmt = excluded.notify_cmt,
    notify_post = excluded.notify_post, notify_cal = excluded.notify_cal, notify_story = excluded.notify_story, notify_news = excluded.notify_news;
end $f$;
revoke all on function public.save_push_sub(text, text, text, text, text, jsonb) from public, anon;
grant execute on function public.save_push_sub(text, text, text, text, text, jsonb) to authenticated;
