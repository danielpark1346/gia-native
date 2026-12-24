-- 라디오: 방송사마다 켜고 끄는 스위치, 유효기간이 있는 주소 보관함. 서버(gia-radio)만 읽고 씀
create table if not exists public.radio_groups (grp text primary key, name text not null, on_air boolean not null default true, note text, updated_at timestamptz not null default now());
create table if not exists public.radio_src (id text primary key, url text not null, until timestamptz not null);
alter table public.radio_groups enable row level security;
alter table public.radio_src enable row level security;
revoke all on public.radio_groups, public.radio_src from anon, authenticated;
insert into public.radio_groups (grp, name, note) values
  ('KBS', 'KBS', '운영자가 전화로 승인받았다고 함. 녹음은 운영자가 보관'), ('MBC', 'MBC', '운영자가 전화로 승인받았다고 함. 녹음은 운영자가 보관'), ('SBS', 'SBS', '운영자가 전화로 승인받았다고 함. 녹음은 운영자가 보관'), ('EBS', 'EBS', '운영자가 전화로 승인받았다고 함. 녹음은 운영자가 보관'),
  ('CBS', 'CBS', '운영자가 전화로 승인받았다고 함. 녹음은 운영자가 보관'), ('BBC', 'BBC', '운영자가 전화로 승인받았다고 함. 녹음은 운영자가 보관'), ('YTN', 'YTN', '운영자가 전화로 승인받았다고 함. 녹음은 운영자가 보관'), ('TBN', 'TBN 교통방송', '운영자가 전화로 승인받았다고 함. 녹음은 운영자가 보관'),
  ('LOCAL', '지역 민영방송', '운영자가 전화로 승인받았다고 함. 녹음은 운영자가 보관'), ('ETC', '그 밖의 방송', null), ('COMM', '동네 방송', null), ('REL', '종교 방송', null), ('FOR', '외국어 방송', null)
on conflict (grp) do nothing;
-- 지금 나오는 프로그램·곡 이름을 잠깐 담아 두는 곳
create table if not exists public.radio_now (k text primary key, v jsonb, until timestamptz not null);
alter table public.radio_now enable row level security;
revoke all on public.radio_now from anon, authenticated;
