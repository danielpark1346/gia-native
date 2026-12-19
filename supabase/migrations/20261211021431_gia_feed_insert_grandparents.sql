drop policy if exists logs_insert on public.baby_logs;
create policy logs_insert on public.baby_logs for insert
with check ( is_parent() or is_god() or (my_chon() <= 1 and kind in ('breast','formula','pumped','pump')) );
