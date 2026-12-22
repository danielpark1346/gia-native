create table if not exists public.blog_posts (
  slug text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{2,80}$'),
  title text not null,
  description text not null,
  body_html text not null,
  tags text[] not null default '{}',
  emoji text not null default '🍼',
  hidden boolean not null default false,
  published_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.blog_posts enable row level security;
revoke all on public.blog_posts from anon, authenticated;
grant select on public.blog_posts to anon, authenticated;
create policy blog_read on public.blog_posts for select to anon, authenticated using (not hidden and published_at <= now());
create index if not exists blog_posts_pub on public.blog_posts (published_at desc) where not hidden;
