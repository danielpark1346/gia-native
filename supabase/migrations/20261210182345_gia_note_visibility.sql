-- 메모·일기 공개 범위: -1 = 나만 보기, 0 = 엄마·아빠만, 1~6촌, 99 = 모두
alter table public.baby_logs add column if not exists max_chon int not null default 99
  check (max_chon in (-1,0,1,2,3,4,5,6,99));
drop policy if exists logs_select on public.baby_logs;
create policy logs_select on public.baby_logs for select using (
  is_member() and (kind <> 'note' or is_my_uid(created_by) or (max_chon >= 0 and max_chon >= my_chon())));
