create table if not exists public.blocks (
  blocker_phone text not null,
  blocked_phone text not null,
  active boolean not null default true,
  created_at timestamptz default now(),
  primary key (blocker_phone, blocked_phone)
);
alter table public.blocks enable row level security;

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_phone text,
  target_type text not null,
  target_id text,
  target_phone text,
  family_id uuid,
  reason text,
  status text default 'open',
  created_at timestamptz default now()
);
alter table public.reports enable row level security;

-- 내 전화
create or replace function public.my_phone() returns text language sql stable security definer set search_path to 'public' as $$
  select phone from members where user_id = auth.uid() limit 1;
$$;

create or replace function public.block_user(p_phone text) returns json language plpgsql security definer set search_path to 'public' as $$
declare me text := my_phone(); t text := regexp_replace(coalesce(p_phone,''),'\D','','g');
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if t = '' or t = me then raise exception 'bad_target'; end if;
  insert into blocks(blocker_phone, blocked_phone, active) values (me, t, true)
    on conflict (blocker_phone, blocked_phone) do update set active = true;
  return json_build_object('ok', true);
end $$;

create or replace function public.unblock_user(p_phone text) returns json language plpgsql security definer set search_path to 'public' as $$
declare me text := my_phone(); t text := regexp_replace(coalesce(p_phone,''),'\D','','g');
begin
  if me is null then raise exception 'not_signed_in'; end if;
  update blocks set active = false where blocker_phone = me and blocked_phone = t;
  return json_build_object('ok', true);
end $$;

create or replace function public.my_blocks() returns setof text language sql stable security definer set search_path to 'public' as $$
  select blocked_phone from blocks where blocker_phone = my_phone() and active;
$$;

create or replace function public.report_content(p_type text, p_id text, p_target_phone text, p_reason text, p_family_id uuid default null)
returns json language plpgsql security definer set search_path to 'public' as $$
declare me text := my_phone();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  insert into reports(reporter_phone, target_type, target_id, target_phone, family_id, reason)
  values (me, p_type, p_id, regexp_replace(coalesce(p_target_phone,''),'\D','','g'), p_family_id, left(coalesce(p_reason,''),500));
  return json_build_object('ok', true);
end $$;

grant execute on function public.my_phone() to authenticated, anon;
grant execute on function public.block_user(text) to authenticated, anon;
grant execute on function public.unblock_user(text) to authenticated, anon;
grant execute on function public.my_blocks() to authenticated, anon;
grant execute on function public.report_content(text,text,text,text,uuid) to authenticated, anon;
