create table if not exists story_likes (
  story_id uuid not null references stories(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (story_id, user_id)
);
alter table story_likes enable row level security;
drop policy if exists sl_select on story_likes;
create policy sl_select on story_likes for select using (is_member());
drop policy if exists sl_insert on story_likes;
create policy sl_insert on story_likes for insert with check (is_member() and user_id = auth.uid());
drop policy if exists sl_delete on story_likes;
create policy sl_delete on story_likes for delete using (user_id = auth.uid());
grant select, insert, delete on story_likes to anon, authenticated;
alter publication supabase_realtime add table story_likes;
drop trigger if exists push_on_story on stories;
create trigger push_on_story after insert on stories for each row execute function push_notify();
