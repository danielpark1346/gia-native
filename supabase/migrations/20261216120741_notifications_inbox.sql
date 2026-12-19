create table if not exists notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  family_id uuid not null,
  section text not null,
  title text, body text, url text, target text, tag text,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists notifications_unread_idx on notifications(user_id) where read_at is null;
alter table notifications enable row level security;

-- notify(서비스롤): 수신자별 알림 항목 저장
create or replace function add_notis(p_uids uuid[], p_family uuid, p_section text, p_title text, p_body text, p_url text, p_target text, p_tag text)
returns void language sql as $$
  insert into notifications(user_id, family_id, section, title, body, url, target, tag)
  select u, p_family, p_section, p_title, p_body, p_url, p_target, p_tag from unnest(p_uids) as u;
$$;

-- notify: 사용자별 안읽은 알림 수 (APNs 뱃지 메시지 외 부분)
create or replace function users_noti_count(p_uids uuid[])
returns table(uid uuid, total int) language sql as $$
  select user_id, count(*)::int as total from notifications where user_id = any(p_uids) and read_at is null group by user_id;
$$;

-- 클라이언트: 내 안읽은 알림 목록(알림함 + 점 + 뱃지 공통 소스)
create or replace function my_notis()
returns table(id bigint, family_id uuid, section text, title text, body text, url text, target text, tag text, created_at timestamptz)
language sql security definer set search_path = public as $$
  select id, family_id, section, title, body, url, target, tag, created_at
  from notifications where user_id = auth.uid() and read_at is null order by created_at desc limit 200;
$$;

-- 클라이언트: 탭 방문 → 그 가족+섹션 알림 읽음
create or replace function read_notis_section(p_family uuid, p_section text)
returns void language sql security definer set search_path = public as $$
  update notifications set read_at = now() where user_id = auth.uid() and family_id = p_family and section = p_section and read_at is null;
$$;

-- 클라이언트: 알림 1건 읽음
create or replace function read_noti(p_id bigint)
returns void language sql security definer set search_path = public as $$
  update notifications set read_at = now() where id = p_id and user_id = auth.uid() and read_at is null;
$$;

-- 클라이언트: 모두 읽음
create or replace function read_all_notis()
returns void language sql security definer set search_path = public as $$
  update notifications set read_at = now() where user_id = auth.uid() and read_at is null;
$$;
