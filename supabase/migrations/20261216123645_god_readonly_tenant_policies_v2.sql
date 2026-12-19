do $$
declare t text;
  tbls text[] := array[
    'baby_events','baby_growth','baby_logs','chat_reads','chat_rooms','chat_state',
    'family_room_out','invites','members','message_reactions','messages','msg_votes',
    'post_comments','post_likes','post_photos','post_votes','posts','push_subscriptions',
    'stories','story_comments','story_likes','story_views','visit_log'];
begin
  foreach t in array tbls loop
    execute format('alter policy tenant_isolation on public.%I using (family_id = my_family() or is_god())', t);
    execute format('create policy tenant_write_ins on public.%I as restrictive for insert with check (family_id = my_family())', t);
    execute format('create policy tenant_write_upd on public.%I as restrictive for update using (family_id = my_family()) with check (family_id = my_family())', t);
    execute format('create policy tenant_write_del on public.%I as restrictive for delete using (family_id = my_family())', t);
  end loop;
end $$;
