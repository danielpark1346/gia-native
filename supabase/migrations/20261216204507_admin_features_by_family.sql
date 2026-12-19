
create or replace function public.admin_features(p_days int, p_family uuid) returns json
language plpgsql stable security definer set search_path to 'public' as $$
declare r json; since timestamptz := now() - make_interval(days => p_days);
begin
  if not admin_ok() then raise exception 'forbidden'; end if;
  with pm as (
    select user_id, phone from members union select user_id, phone from identity_log
  ), ev0 as (
    select 'post' f, created_by uid, family_id from posts where created_at > since
    union all select 'comment', created_by, family_id from post_comments where created_at > since
    union all select 'like', user_id, family_id from post_likes where created_at > since
    union all select 'post_vote', user_id, family_id from post_votes where created_at > since
    union all select 'story', created_by, family_id from stories where created_at > since
    union all select 'story_cmt', created_by, family_id from story_comments where created_at > since
    union all select 'story_like', user_id, family_id from story_likes where created_at > since
    union all select 'chat_' || case when room like 'dm:%' then 'dm' when room like 'r:%' then 'group' else 'family' end, created_by, family_id from messages where created_at > since
    union all select 'chat_media', created_by, family_id from messages where created_at > since and kind in ('image','video','file')
    union all select 'chat_sticker', created_by, family_id from messages where created_at > since and kind = 'sticker'
    union all select 'chat_poll', created_by, family_id from messages where created_at > since and kind = 'poll'
    union all select 'chat_share', created_by, family_id from messages where created_at > since and kind = 'post'
    union all select 'reaction', user_id, family_id from message_reactions where created_at > since
    union all select 'group_room', created_by, family_id from chat_rooms where created_at > since
    union all select 'log_' || case when kind in ('breast','formula','pumped','pump') then 'feed' when kind = 'diaper' then 'diaper' when kind = 'sleep' then 'sleep' when kind in ('temp','med') then 'health' when kind = 'note' then 'note' else 'etc' end, created_by, family_id from baby_logs where created_at > since
    union all select case when kind = 'todo' then 'todo' else 'event' end, created_by, family_id from baby_events where created_at > since
    union all select 'event_remind', created_by, family_id from baby_events where created_at > since and remind_min is not null
    union all select 'health_rec', created_by, family_id from health_records where created_at > since
    union all select 'growth', created_by, family_id from baby_growth where created_at > since
  ), ev as (select * from ev0 where p_family is null or family_id = p_family)
  select json_build_object('days', p_days, 'family', p_family,
    'active', (select count(distinct phone) from members where last_seen > since and (p_family is null or family_id = p_family)),
    'members', (select count(distinct phone) from members where p_family is null or family_id = p_family),
    'features', coalesce(json_agg(json_build_object('f', x.f, 'users', x.users, 'actions', x.actions, 'families', x.fams)), '[]'::json))
  into r from (
    select ev.f, count(distinct coalesce(pm.phone, ev.uid::text)) users, count(*) actions, count(distinct ev.family_id) fams
    from ev left join pm on pm.user_id = ev.uid group by ev.f
  ) x;
  return r;
end $$;
grant execute on function public.admin_features(int, uuid) to authenticated;
