-- 자유 해시태그 (#지아는 category='baby' 로 고정 관리)
alter table public.posts add column if not exists tags text[] not null default '{}';
update public.posts set tags = array['일상'] where category = 'daily' and tags = '{}';
create index if not exists posts_tags_idx on public.posts using gin (tags);
