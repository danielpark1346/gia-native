alter policy "ev_delete" on public."baby_events" using (((select is_parent()) OR is_my_uid(created_by)));
alter policy "ev_update" on public."baby_events" using (((select is_parent()) OR is_my_uid(created_by))) with check (((select is_parent()) OR is_my_uid(created_by)));
alter policy "tenant_isolation" on public."baby_events" using ((family_id = (select my_family()))) with check ((family_id = (select my_family())));
alter policy "growth_delete" on public."baby_growth" using (((select is_parent()) OR (select is_god())));
alter policy "growth_insert" on public."baby_growth" with check (((select is_parent()) OR (select is_god())));
alter policy "growth_select" on public."baby_growth" using ((select is_member()));
alter policy "growth_update" on public."baby_growth" using (((select is_parent()) OR (select is_god()))) with check (((select is_parent()) OR (select is_god())));
alter policy "tenant_isolation" on public."baby_growth" using ((family_id = (select my_family()))) with check ((family_id = (select my_family())));
alter policy "logs_delete" on public."baby_logs" using ((((select is_parent()) AND ((kind <> 'note'::text) OR is_my_uid(created_by))) OR (select is_god())));
alter policy "logs_insert" on public."baby_logs" with check (((select is_parent()) OR (select is_god()) OR (((select my_chon()) <= 1) AND (kind = ANY (ARRAY['breast'::text, 'formula'::text, 'pumped'::text, 'pump'::text])))));
alter policy "logs_select" on public."baby_logs" using (((select is_member()) AND (is_my_uid(created_by) OR (select is_god()) OR ((max_chon >= 0) AND (max_chon >= (select my_chon())) AND ((vis_side IS NULL) OR ((select my_side()) = 'B'::text) OR ((select my_side()) = vis_side))))));
alter policy "logs_update" on public."baby_logs" using ((((select is_parent()) AND ((kind <> 'note'::text) OR is_my_uid(created_by))) OR (select is_god()))) with check ((((select is_parent()) AND ((kind <> 'note'::text) OR is_my_uid(created_by))) OR (select is_god())));
alter policy "tenant_isolation" on public."baby_logs" using ((family_id = (select my_family()))) with check ((family_id = (select my_family())));
alter policy "tenant_isolation" on public."chat_reads" using ((family_id = (select my_family()))) with check ((family_id = (select my_family())));
alter policy "tenant_isolation" on public."chat_rooms" using ((family_id = (select my_family()))) with check ((family_id = (select my_family())));
alter policy "state_select" on public."chat_state" using ((phone = (select my_phone())));
alter policy "tenant_isolation" on public."chat_state" using ((family_id = (select my_family()))) with check ((family_id = (select my_family())));
alter policy "families_select" on public."families" using (((id = (select my_family())) OR (select is_god())));
alter policy "fro_select" on public."family_room_out" using ((select is_member()));
alter policy "tenant_isolation" on public."family_room_out" using ((family_id = (select my_family()))) with check ((family_id = (select my_family())));
alter policy "hr_delete" on public."health_records" using (((select is_parent()) OR is_my_uid(created_by)));
alter policy "hr_select" on public."health_records" using (((select is_member()) AND ((select is_god()) OR is_my_uid(created_by) OR (select is_parent()) OR ((max_chon >= (select my_chon())) AND ((vis_side IS NULL) OR ((select my_side()) = 'B'::text) OR ((select my_side()) = vis_side))))));
alter policy "hr_update" on public."health_records" using (((select is_parent()) OR is_my_uid(created_by)));
alter policy "tenant_isolation" on public."health_records" using ((family_id = (select my_family())));
alter policy "invites_parent_all" on public."invites" using ((select is_parent())) with check ((select is_parent()));
alter policy "tenant_isolation" on public."invites" using ((family_id = (select my_family()))) with check ((family_id = (select my_family())));
alter policy "members_delete" on public."members" using ((select is_parent()));
alter policy "members_select" on public."members" using ((select is_member()));
alter policy "tenant_isolation" on public."members" using ((family_id = (select my_family()))) with check ((family_id = (select my_family())));
alter policy "tenant_isolation" on public."message_reactions" using ((family_id = (select my_family()))) with check ((family_id = (select my_family())));
alter policy "tenant_isolation" on public."messages" using ((family_id = (select my_family()))) with check ((family_id = (select my_family())));
alter policy "tenant_isolation" on public."msg_votes" using ((family_id = (select my_family()))) with check ((family_id = (select my_family())));
alter policy "comments_delete" on public."post_comments" using ((is_my_uid(created_by) OR (select is_parent()) OR (select is_god())));
alter policy "comments_update" on public."post_comments" using ((is_my_uid(created_by) OR (select is_god()))) with check ((is_my_uid(created_by) OR (select is_god())));
alter policy "tenant_isolation" on public."post_comments" using ((family_id = (select my_family()))) with check ((family_id = (select my_family())));
alter policy "tenant_isolation" on public."post_likes" using ((family_id = (select my_family()))) with check ((family_id = (select my_family())));
alter policy "photos_delete" on public."post_photos" using (((select is_parent()) OR (select is_god()) OR (EXISTS ( SELECT 1
   FROM posts
  WHERE ((posts.id = post_photos.post_id) AND is_my_uid(posts.created_by))))));
alter policy "photos_insert" on public."post_photos" with check (((select is_parent()) OR (select is_god()) OR (EXISTS ( SELECT 1
   FROM posts
  WHERE ((posts.id = post_photos.post_id) AND is_my_uid(posts.created_by))))));
alter policy "photos_select" on public."post_photos" using (((select is_member()) AND can_see_post(post_id)));
alter policy "tenant_isolation" on public."post_photos" using ((family_id = (select my_family()))) with check ((family_id = (select my_family())));
alter policy "tenant_isolation" on public."post_votes" using ((family_id = (select my_family()))) with check ((family_id = (select my_family())));
alter policy "posts_delete" on public."posts" using (((select is_parent()) OR is_my_uid(created_by) OR (select is_god())));
alter policy "posts_update" on public."posts" using (((select is_parent()) OR is_my_uid(created_by) OR (select is_god()))) with check (((select is_parent()) OR is_my_uid(created_by) OR (select is_god())));
alter policy "tenant_isolation" on public."posts" using ((family_id = (select my_family()))) with check ((family_id = (select my_family())));
alter policy "tenant_isolation" on public."push_subscriptions" using ((family_id = (select my_family()))) with check ((family_id = (select my_family())));
alter policy "tenant_isolation" on public."stories" using ((family_id = (select my_family()))) with check ((family_id = (select my_family())));
alter policy "tenant_isolation" on public."story_comments" using ((family_id = (select my_family()))) with check ((family_id = (select my_family())));
alter policy "sl_select" on public."story_likes" using ((select is_member()));
alter policy "tenant_isolation" on public."story_likes" using ((family_id = (select my_family()))) with check ((family_id = (select my_family())));
alter policy "sv_select" on public."story_views" using ((select is_member()));
alter policy "tenant_isolation" on public."story_views" using ((family_id = (select my_family()))) with check ((family_id = (select my_family())));
alter policy "tenant_isolation" on public."visit_log" using ((family_id = (select my_family()))) with check ((family_id = (select my_family())));
alter policy "vlog_sel" on public."visit_log" using ((select is_member()));
alter table public.messages add column if not exists updated_at timestamptz;
alter table public.messages alter column updated_at set default now();
create or replace function public.msg_touch() returns trigger language plpgsql as $f$
begin new.updated_at := now(); return new; end $f$;
drop trigger if exists msg_touch on public.messages;
create trigger msg_touch before update on public.messages for each row execute function public.msg_touch();
create index if not exists idx_messages_fam_upd on public.messages (family_id, updated_at) where updated_at is not null;
create index if not exists idx_messages_fam_room_id on public.messages (family_id, room, id desc);
create table if not exists public.message_tombstones (
  id bigint primary key, family_id uuid, room text, deleted_at timestamptz not null default now());
alter table public.message_tombstones enable row level security;
create index if not exists idx_msg_tomb_fam_del on public.message_tombstones (family_id, deleted_at);
drop policy if exists tomb_select on public.message_tombstones;
create policy tomb_select on public.message_tombstones for select to authenticated
  using (family_id = (select my_family()) and in_room(room));
revoke all on public.message_tombstones from anon;
grant select on public.message_tombstones to authenticated;
create or replace function public.msg_tombstone() returns trigger language plpgsql security definer set search_path to 'public' as $f$
begin insert into message_tombstones(id, family_id, room) values (old.id, old.family_id, old.room)
  on conflict (id) do update set deleted_at = now(); return old; end $f$;
drop trigger if exists msg_tombstone on public.messages;
create trigger msg_tombstone after delete on public.messages for each row execute function public.msg_tombstone();
create or replace function public.msgs_bootstrap(p_n int default 50)
returns json language sql stable security invoker set search_path to 'public' as $f$
  with recursive f as (select my_family() fid),
  r as (
    (select m.room from messages m, f where m.family_id = f.fid order by m.room limit 1)
    union all
    select (select m.room from messages m, f where m.family_id = f.fid and m.room > r.room order by m.room limit 1) from r where r.room is not null
  ),
  vis as (select room from r where room is not null and in_room(room))
  select json_build_object('now', now() - interval '10 seconds',
    'msgs', coalesce((select json_agg(x order by x.id) from (
      select m.* from vis cross join lateral (
        select * from messages m, f where m.family_id = f.fid and m.room = vis.room order by m.id desc limit greatest(1, least(coalesce(p_n, 50), 200))) m) x), '[]'::json),
    'n', greatest(1, least(coalesce(p_n, 50), 200)));
$f$;
create or replace function public.msgs_sync(p_since timestamptz)
returns json language sql stable security invoker set search_path to 'public' as $f$
  with f as (select my_family() fid),
  ch as (select m.* from messages m, f where m.family_id = f.fid and m.updated_at > p_since order by m.updated_at limit 501),
  del as (select t.id from message_tombstones t, f where t.family_id = f.fid and t.deleted_at > p_since limit 2001)
  select json_build_object('now', now() - interval '10 seconds',
    'truncated', (select count(*) from ch) > 500 or (select count(*) from del) > 2000,
    'msgs', coalesce((select json_agg(ch order by ch.id) from ch), '[]'::json),
    'deleted', coalesce((select json_agg(del.id) from del), '[]'::json));
$f$;
grant execute on function public.msgs_bootstrap(int) to authenticated;
grant execute on function public.msgs_sync(timestamptz) to authenticated;
revoke execute on function public.msgs_bootstrap(int) from anon, public;
revoke execute on function public.msgs_sync(timestamptz) from anon, public;
create or replace function public.member_stats()
returns json language sql stable security invoker set search_path to 'public' as $f$
  select json_build_object(
    'cmt', coalesce((select json_object_agg(created_by, n) from (select created_by, count(*) n from post_comments group by created_by) a), '{}'::json),
    'posts', coalesce((select json_object_agg(created_by, n) from (select created_by, count(*) n from posts group by created_by) b), '{}'::json),
    'likeGot', coalesce((select json_object_agg(created_by, n) from (select p.created_by, count(*) n from post_likes l join posts p on p.id = l.post_id group by p.created_by) c), '{}'::json),
    'likeGave', coalesce((select json_object_agg(user_id, n) from (select l.user_id, count(*) n from post_likes l join posts p on p.id = l.post_id group by l.user_id) d), '{}'::json),
    'media', coalesce((select json_object_agg(created_by, n) from (select p.created_by, count(*) n from post_photos ph join posts p on p.id = ph.post_id group by p.created_by) e), '{}'::json));
$f$;
grant execute on function public.member_stats() to authenticated;
revoke execute on function public.member_stats() from anon, public;
