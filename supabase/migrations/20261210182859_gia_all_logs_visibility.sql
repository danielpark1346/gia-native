-- 오늘의 지아 모든 기록에 공개 범위 적용 (-1 나만, 0 엄마·아빠, 1~6촌, 99 모두)
drop policy if exists logs_select on public.baby_logs;
create policy logs_select on public.baby_logs for select using (
  is_member() and (is_my_uid(created_by) or (max_chon >= 0 and max_chon >= my_chon())));
