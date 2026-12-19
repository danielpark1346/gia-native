create table if not exists stories (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid(),
  media_path text not null,
  media_poster text,
  kind text not null default 'image',
  width int, height int,
  caption text,
  max_chon int not null default 99,
  vis_side text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours')
);
create index if not exists stories_exp_idx on stories(expires_at);
create index if not exists stories_creator_idx on stories(created_by);

create table if not exists story_views (
  story_id uuid not null references stories(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  viewed_at timestamptz not null default now(),
  primary key (story_id, user_id)
);

alter table stories enable row level security;
alter table story_views enable row level security;

drop policy if exists stories_select on stories;
create policy stories_select on stories for select using (
  is_member() and expires_at > now() and (
    is_god() or created_by = auth.uid() or is_parent() or
    (max_chon >= my_chon() and (vis_side is null or my_side() = 'B' or my_side() = vis_side))
  )
);
drop policy if exists stories_insert on stories;
create policy stories_insert on stories for insert with check (is_member() and created_by = auth.uid());
drop policy if exists stories_delete on stories;
create policy stories_delete on stories for delete using (created_by = auth.uid() or is_parent());

drop policy if exists sv_select on story_views;
create policy sv_select on story_views for select using (is_member());
drop policy if exists sv_insert on story_views;
create policy sv_insert on story_views for insert with check (is_member() and user_id = auth.uid());

grant select, insert, delete on stories to anon, authenticated;
grant select, insert on story_views to anon, authenticated;
