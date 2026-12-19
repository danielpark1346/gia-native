create table if not exists public.identity_log (
  phone text not null,
  user_id uuid not null,
  visit_count int default 0,
  active_sec int default 0,
  last_seen timestamptz,
  created_at timestamptz default now(),
  primary key (phone, user_id)
);
alter table public.identity_log enable row level security;

create or replace function public.reclaim_identity()
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := auth.uid(); v_phone text; old_uids uuid[];
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select phone into v_phone from members where user_id = v_uid limit 1;
  if v_phone is null then return json_build_object('ok', false, 'reason', 'no_phone'); end if;

  -- 내 현재 통계를 원장에 스냅샷(보존)
  insert into identity_log(phone, user_id, visit_count, active_sec, last_seen)
  select v_phone, v_uid, coalesce(max(m.visit_count),0), coalesce(max(m.active_sec),0), max(m.last_seen)
  from members m where m.user_id = v_uid and m.phone = v_phone
  on conflict (phone, user_id) do update set
    visit_count = greatest(identity_log.visit_count, excluded.visit_count),
    active_sec  = greatest(identity_log.active_sec, excluded.active_sec),
    last_seen   = greatest(coalesce(identity_log.last_seen, excluded.last_seen), excluded.last_seen);

  old_uids := array(select distinct user_id from (
      select user_id from identity_log where phone = v_phone
      union select user_id from members where phone = v_phone
    ) q where user_id <> v_uid);
  if old_uids is null or array_length(old_uids,1) = 0 then return json_build_object('ok', true, 'moved', 0); end if;

  -- 작성 콘텐츠(created_by) 이관
  update posts          set created_by = v_uid where created_by = any(old_uids);
  update post_comments  set created_by = v_uid where created_by = any(old_uids);
  update stories        set created_by = v_uid where created_by = any(old_uids);
  update story_comments set created_by = v_uid where created_by = any(old_uids);
  update messages       set created_by = v_uid where created_by = any(old_uids);
  update baby_logs      set created_by = v_uid where created_by = any(old_uids);
  update baby_events    set created_by = v_uid where created_by = any(old_uids);
  update baby_growth    set created_by = v_uid where created_by = any(old_uids);

  -- 소유(user_id) 이관 — 이미 내 것이 있으면 건너뜀(충돌 회피, 삭제 없음)
  update post_likes pl set user_id = v_uid where pl.user_id = any(old_uids) and not exists (select 1 from post_likes b where b.post_id=pl.post_id and b.user_id=v_uid);
  update story_likes sl set user_id = v_uid where sl.user_id = any(old_uids) and not exists (select 1 from story_likes b where b.story_id=sl.story_id and b.user_id=v_uid);
  update story_views sv set user_id = v_uid where sv.user_id = any(old_uids) and not exists (select 1 from story_views b where b.story_id=sv.story_id and b.user_id=v_uid);
  update message_reactions mr set user_id = v_uid where mr.user_id = any(old_uids) and not exists (select 1 from message_reactions b where b.message_id=mr.message_id and b.user_id=v_uid);
  update post_votes pv set user_id = v_uid where pv.user_id = any(old_uids) and not exists (select 1 from post_votes b where b.post_id=pv.post_id and b.option_id=pv.option_id and b.user_id=v_uid);
  update msg_votes mv set user_id = v_uid where mv.user_id = any(old_uids) and not exists (select 1 from msg_votes b where b.message_id=mv.message_id and b.option_id=mv.option_id and b.user_id=v_uid);
  update chat_reads cr set user_id = v_uid where cr.user_id = any(old_uids) and not exists (select 1 from chat_reads b where b.family_id=cr.family_id and b.room=cr.room and b.user_id=v_uid);
  update push_subscriptions set user_id = v_uid where user_id = any(old_uids);
  update visit_log set user_id = v_uid where user_id = any(old_uids);

  -- 통계: 원장 스냅샷 기준 흡수(방문=최대, 체류=합산), 이후 중복합산 방지로 옛 체류 0 처리
  update members me set
    visit_count = greatest(coalesce(me.visit_count,0), coalesce((select max(visit_count) from identity_log where phone=v_phone and user_id=any(old_uids)),0)),
    active_sec  = coalesce(me.active_sec,0) + coalesce((select sum(active_sec) from identity_log where phone=v_phone and user_id=any(old_uids)),0),
    last_seen   = greatest(coalesce(me.last_seen, now()), coalesce((select max(last_seen) from identity_log where phone=v_phone and user_id=any(old_uids)), me.last_seen))
  where me.user_id = v_uid;
  update identity_log set active_sec = 0 where phone = v_phone and user_id = any(old_uids);

  return json_build_object('ok', true, 'moved', array_length(old_uids,1));
end $$;
grant execute on function public.reclaim_identity() to authenticated, anon;
