create table if not exists story_comments (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references stories(id) on delete cascade,
  body text not null,
  created_by uuid not null default auth.uid(),
  max_chon int not null default 99,
  vis_side text,
  created_at timestamptz not null default now()
);
create index if not exists story_comments_sid on story_comments(story_id);
alter table story_comments enable row level security;
drop policy if exists sc_select on story_comments;
create policy sc_select on story_comments for select using (
  is_member() and (is_god() or created_by = auth.uid() or is_parent() or (max_chon >= my_chon() and (vis_side is null or my_side() = 'B' or my_side() = vis_side)))
);
drop policy if exists sc_insert on story_comments;
create policy sc_insert on story_comments for insert with check (is_member() and created_by = auth.uid());
drop policy if exists sc_delete on story_comments;
create policy sc_delete on story_comments for delete using (created_by = auth.uid() or is_parent());
grant select, insert, delete on story_comments to anon, authenticated;
alter publication supabase_realtime add table story_comments;
