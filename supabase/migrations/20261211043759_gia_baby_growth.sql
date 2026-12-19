create table if not exists public.baby_growth (
  id uuid primary key default gen_random_uuid(),
  created_by uuid default auth.uid(),
  measured_on date not null default (now() at time zone 'Asia/Seoul')::date,
  weight_kg numeric,
  height_cm numeric,
  memo text,
  created_at timestamptz default now()
);
alter table public.baby_growth enable row level security;
drop policy if exists growth_select on public.baby_growth;
drop policy if exists growth_insert on public.baby_growth;
drop policy if exists growth_update on public.baby_growth;
drop policy if exists growth_delete on public.baby_growth;
create policy growth_select on public.baby_growth for select using (is_member());
create policy growth_insert on public.baby_growth for insert with check (is_parent() or is_god());
create policy growth_update on public.baby_growth for update using (is_parent() or is_god()) with check (is_parent() or is_god());
create policy growth_delete on public.baby_growth for delete using (is_parent() or is_god());
