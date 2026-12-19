create table if not exists section_seen (
  user_id uuid not null,
  family_id uuid not null,
  section text not null,
  cnt int not null default 0,
  updated_at timestamptz default now(),
  primary key (user_id, family_id, section)
);
alter table section_seen enable row level security;

-- notify(서비스롤): 수신자들의 해당 섹션 카운트 +1
create or replace function bump_section(p_uids uuid[], p_family uuid, p_section text)
returns void language sql as $$
  insert into section_seen(user_id, family_id, section, cnt, updated_at)
  select u, p_family, p_section, 1, now() from unnest(p_uids) as u
  on conflict (user_id, family_id, section) do update set cnt = section_seen.cnt + 1, updated_at = now();
$$;

-- 클라이언트: 활성 가족의 내 섹션 미확인 수 조회
create or replace function my_sections(p_family uuid)
returns table(section text, cnt int) language sql security definer set search_path = public as $$
  select section, cnt from section_seen where user_id = auth.uid() and family_id = p_family and cnt > 0;
$$;

-- 클라이언트: 섹션 방문 시 해당 섹션 0으로
create or replace function clear_section(p_family uuid, p_section text)
returns void language sql security definer set search_path = public as $$
  insert into section_seen(user_id, family_id, section, cnt, updated_at)
  values (auth.uid(), p_family, p_section, 0, now())
  on conflict (user_id, family_id, section) do update set cnt = 0, updated_at = now();
$$;
