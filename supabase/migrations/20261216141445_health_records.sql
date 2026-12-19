create table if not exists health_records (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null,
  baby_id uuid,
  title text not null,
  kind text default 'etc',
  record_date date,
  files jsonb not null default '[]'::jsonb,
  memo text,
  event_id uuid,
  event_key text,
  max_chon int default 99,
  vis_side text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists health_records_fam_idx on health_records(family_id, record_date desc);
alter table health_records enable row level security;

-- 테넌트 격리(읽기는 active_family=god일 때 그 가족으로 스코프), 쓰기는 멤버인 가족만
create policy tenant_isolation on health_records as restrictive for all using (family_id = my_family());
create policy tenant_write_ins on health_records as restrictive for insert with check (member_of(family_id));
create policy tenant_write_upd on health_records as restrictive for update using (member_of(family_id)) with check (member_of(family_id));
create policy tenant_write_del on health_records as restrictive for delete using (member_of(family_id));

-- 공개범위: 작성자/부모/god 또는 chon·side 범위
create policy hr_select on health_records for select using (
  is_member() and (is_god() or is_my_uid(created_by) or is_parent()
    or ((max_chon >= my_chon()) and (vis_side is null or my_side()='B' or my_side()=vis_side))));
create policy hr_insert on health_records for insert with check (is_member() and created_by = auth.uid());
create policy hr_update on health_records for update using (is_parent() or is_my_uid(created_by));
create policy hr_delete on health_records for delete using (is_parent() or is_my_uid(created_by));
