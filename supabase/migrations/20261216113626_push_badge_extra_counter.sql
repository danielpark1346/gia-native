create table if not exists push_badge (
  user_id uuid primary key,
  extra int not null default 0,
  updated_at timestamptz default now()
);
alter table push_badge enable row level security;

-- 비메시지 알림: 수신자 extra +1, 새 값 반환 (service role 전용 호출)
create or replace function bump_badge(p_uids uuid[])
returns table(uid uuid, extra int)
language sql
as $$
  insert into push_badge(user_id, extra, updated_at)
  select u, 1, now() from unnest(p_uids) as u
  on conflict (user_id) do update set extra = push_badge.extra + 1, updated_at = now()
  returning user_id, extra;
$$;

-- 현재 extra 읽기 (메시지 알림일 때 증가 없이 조회)
create or replace function get_badge(p_uids uuid[])
returns table(uid uuid, extra int)
language sql
as $$
  select user_id, extra from push_badge where user_id = any(p_uids);
$$;

-- 내 extra 0으로 리셋 (클라이언트가 앱 열 때 호출)
create or replace function reset_badge()
returns void
language sql
security definer
set search_path = public
as $$
  insert into push_badge(user_id, extra, updated_at)
  values (auth.uid(), 0, now())
  on conflict (user_id) do update set extra = 0, updated_at = now();
$$;
