-- members → invites FK 먼저 제거
alter table public.members drop constraint members_phone_fkey;

-- 초대 PK: 전화번호(전역) → (가족, 전화번호)
alter table public.invites drop constraint invites_pkey;
alter table public.invites add primary key (family_id, phone);

-- members → invites FK 를 복합키로 재생성
alter table public.members add constraint members_phone_fkey
  foreign key (family_id, phone) references public.invites(family_id, phone) on delete cascade;

-- 가족: 성/이름 분리 컬럼
alter table public.families add column if not exists baby_surname text;
alter table public.families add column if not exists baby_first text;
update public.families set baby_surname='박', baby_first='지아' where id='00000000-0000-0000-0000-000000000001';
update public.families set baby_first = baby_name where baby_first is null;

-- 번호 인증 (클라이언트 직접접근 없음, RPC로만)
create table if not exists public.phone_verifications (
  phone text primary key,
  code text not null,
  attempts integer not null default 0,
  verified boolean not null default false,
  verified_at timestamptz,
  expires_at timestamptz not null default now() + interval '5 minutes',
  created_at timestamptz not null default now()
);
alter table public.phone_verifications enable row level security;

-- 내 가족 정보는 내가 읽을 수 있게
drop policy if exists families_select on public.families;
create policy families_select on public.families for select to public using (id = public.my_family());
