alter policy "ev_insert" on public."baby_events" with check (((select is_member()) AND (created_by = (select auth.uid()))));
alter policy "ev_select" on public."baby_events" using (((select is_member()) AND ((select is_god()) OR (created_by = (select auth.uid())) OR ((vis_chon >= 0) AND ((select my_chon()) <= vis_chon) AND ((vis_side IS NULL) OR ((select my_side()) = 'B'::text) OR ((select my_side()) = vis_side))) OR ((select my_phone()) = ANY (vis_phones)))));
alter policy "reads_insert" on public."chat_reads" with check ((in_room(room) AND (user_id = (select auth.uid()))));
alter policy "reads_update" on public."chat_reads" using ((user_id = (select auth.uid()))) with check ((user_id = (select auth.uid())));
alter policy "hr_insert" on public."health_records" with check (((select is_member()) AND (created_by = (select auth.uid()))));
alter policy "react_delete" on public."message_reactions" using ((user_id = (select auth.uid())));
alter policy "react_insert" on public."message_reactions" with check (((user_id = (select auth.uid())) AND (EXISTS ( SELECT 1
   FROM messages m
  WHERE ((m.id = message_reactions.message_id) AND in_room(m.room))))));
alter policy "react_update" on public."message_reactions" using ((user_id = (select auth.uid()))) with check ((user_id = (select auth.uid())));
alter policy "msg_insert" on public."messages" with check ((in_room(room) AND (created_by = (select auth.uid()))));
alter policy "comments_insert" on public."post_comments" with check ((can_see_post(post_id) AND (created_by = (select auth.uid())) AND ((parent_id IS NULL) OR (EXISTS ( SELECT 1
   FROM post_comments c
  WHERE ((c.id = post_comments.parent_id) AND (c.post_id = post_comments.post_id)))))));
alter policy "comments_select" on public."post_comments" using ((can_see_post(post_id) AND ((select is_god()) OR (created_by = (select auth.uid())) OR (select is_parent()) OR ((max_chon >= (select my_chon())) AND ((vis_side IS NULL) OR ((select my_side()) = 'B'::text) OR ((select my_side()) = vis_side))))));
alter policy "likes_delete" on public."post_likes" using ((user_id = (select auth.uid())));
alter policy "likes_insert" on public."post_likes" with check ((can_see_post(post_id) AND (user_id = (select auth.uid()))));
alter policy "votes_delete" on public."post_votes" using ((user_id = (select auth.uid())));
alter policy "votes_insert" on public."post_votes" with check ((can_see_post(post_id) AND (user_id = (select auth.uid()))));
alter policy "posts_insert" on public."posts" with check (((select is_member()) AND (created_by = (select auth.uid()))));
alter policy "posts_select" on public."posts" using (((select is_member()) AND ((select is_god()) OR (created_by = (select auth.uid())) OR ((cardinality(allow_phones) > 0) AND ((select my_phone()) = ANY (allow_phones))) OR ((cardinality(allow_phones) = 0) AND ((select is_parent()) OR ((max_chon >= (select my_chon())) AND ((vis_side IS NULL) OR ((select my_side()) = 'B'::text) OR ((select my_side()) = vis_side))))))));
alter policy "push_own_delete" on public."push_subscriptions" using ((user_id = (select auth.uid())));
alter policy "push_own_insert" on public."push_subscriptions" with check (((user_id = (select auth.uid())) AND (select is_member())));
alter policy "push_own_select" on public."push_subscriptions" using ((user_id = (select auth.uid())));
alter policy "push_own_update" on public."push_subscriptions" using ((user_id = (select auth.uid()))) with check ((user_id = (select auth.uid())));
alter policy "stories_delete" on public."stories" using (((created_by = (select auth.uid())) OR (select is_parent())));
alter policy "stories_insert" on public."stories" with check (((select is_member()) AND (created_by = (select auth.uid()))));
alter policy "stories_select" on public."stories" using (((select is_member()) AND (expires_at > now()) AND ((select is_god()) OR (created_by = (select auth.uid())) OR (select is_parent()) OR ((max_chon >= (select my_chon())) AND ((vis_side IS NULL) OR ((select my_side()) = 'B'::text) OR ((select my_side()) = vis_side))))));
alter policy "sc_delete" on public."story_comments" using (((created_by = (select auth.uid())) OR (select is_parent())));
alter policy "sc_insert" on public."story_comments" with check (((select is_member()) AND (created_by = (select auth.uid()))));
alter policy "sc_select" on public."story_comments" using (((select is_member()) AND ((select is_god()) OR (created_by = (select auth.uid())) OR (select is_parent()) OR ((max_chon >= (select my_chon())) AND ((vis_side IS NULL) OR ((select my_side()) = 'B'::text) OR ((select my_side()) = vis_side))))));
alter policy "sl_delete" on public."story_likes" using ((user_id = (select auth.uid())));
alter policy "sl_insert" on public."story_likes" with check (((select is_member()) AND (user_id = (select auth.uid()))));
alter policy "sv_insert" on public."story_views" with check (((select is_member()) AND (user_id = (select auth.uid()))));
do $$
declare r record; cols text; nm text;
begin
  for r in select c.conrelid, c.conname, c.conkey, t.relname from pg_constraint c join pg_class t on t.oid=c.conrelid join pg_namespace n on n.oid=t.relnamespace
    where n.nspname='public' and c.contype='f' and c.conname in ('baby_events_created_by_fkey','baby_logs_created_by_fkey','chat_reads_user_id_fkey','chat_rooms_created_by_fkey','invite_codes_family_id_fkey','members_phone_fkey','message_reactions_user_id_fkey','messages_created_by_fkey','messages_post_id_fkey','messages_reply_to_fkey','post_comments_created_by_fkey','post_likes_user_id_fkey')
  loop
    select string_agg(quote_ident(a.attname), ',' order by k.ord) into cols
      from unnest(r.conkey) with ordinality k(attnum, ord) join pg_attribute a on a.attrelid=r.conrelid and a.attnum=k.attnum;
    nm := left('idx_' || replace(r.conname, '_fkey', ''), 63);
    execute format('create index if not exists %I on public.%I (%s)', nm, r.relname, cols);
  end loop;
end $$;
create or replace function public.log_sms_send(p_phone text, p_ok boolean default true)
 returns void language plpgsql security definer set search_path to 'public'
as $function$
declare d text := regexp_replace(coalesce(p_phone,''), '\D', '', 'g');
begin
  if d like '82%' then d := '0' || substr(d, 3); end if;
  -- 한국 휴대폰 번호 형식만 기록 (아무 문자열로 기록 쌓기 방지)
  if d !~ '^01[016789][0-9]{7,8}$' or d in ('<PHONE>') then return; end if;   -- 심사용 테스트 번호는 실제 문자 안 나감
  -- 같은 번호 10초 안 중복 기록 방지
  if exists (select 1 from sms_log where phone = d and at > now() - interval '10 seconds') then return; end if;
  -- 같은 번호 하루 20건, 전체 1분 60건 넘으면 기록 안 함 (남용 방지)
  if (select count(*) from sms_log where phone = d and at > now() - interval '1 day') >= 20 then return; end if;
  if (select count(*) from sms_log where at > now() - interval '1 minute') >= 60 then return; end if;
  insert into sms_log(phone, ok) values (d, coalesce(p_ok, true));
end $function$;
create index if not exists idx_sms_log_phone_at on public.sms_log (phone, at);
create index if not exists idx_sms_log_at on public.sms_log (at);
