
create table if not exists public.churn_log (
  id bigint generated always as identity primary key,
  phone text, user_id uuid, family_id uuid, family_name text, role text, nickname text,
  kind text not null,
  at timestamptz not null default now()
);
alter table public.churn_log enable row level security;
revoke all on public.churn_log from anon, authenticated;

create or replace function public.log_member_removed() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  insert into churn_log(phone, user_id, family_id, family_name, role, nickname, kind)
  values (old.phone, old.user_id, old.family_id,
          (select coalesce(baby_name, name) from families where id = old.family_id),
          old.role, old.nickname,
          case when auth.uid() is null then 'system' when auth.uid() = old.user_id then 'self' else 'removed' end);
  return old;
exception when others then return old;
end $$;
create trigger churn_on_member_delete after delete on public.members for each row execute function log_member_removed();

create or replace function public.log_family_removed() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  insert into churn_log(family_id, family_name, kind) values (old.id, coalesce(old.baby_name, old.name), 'family_deleted');
  return old;
exception when others then return old;
end $$;
create trigger churn_on_family_delete after delete on public.families for each row execute function log_family_removed();

create or replace function public.admin_churn() returns json
language plpgsql stable security definer set search_path to 'public' as $$
declare r json;
begin
  if not admin_ok() then raise exception 'forbidden'; end if;
  with cur as (select distinct phone from members where phone is not null),
  ever as (select phone from cur union select phone from identity_log where phone is not null union select phone from churn_log where phone is not null),
  gone as (select phone from ever except select phone from cur),
  c30 as (select distinct phone from churn_log where at > now() - interval '30 days' and phone is not null and phone not in (select phone from cur))
  select json_build_object(
    'ever', (select count(*) from ever),
    'current', (select count(*) from cur),
    'gone_total', (select count(*) from gone),
    'gone_30d', (select count(*) from c30),
    'left_family_30d', (select count(*) from churn_log where at > now() - interval '30 days' and kind in ('self','removed') and phone in (select phone from cur)),
    'removed_30d', (select count(*) from churn_log where at > now() - interval '30 days' and kind = 'removed'),
    'families_deleted_30d', (select count(*) from churn_log where at > now() - interval '30 days' and kind = 'family_deleted'),
    'dormant_30d', (select count(*) from (select phone, max(last_seen) ls from members group by phone) x where ls is null or ls < now() - interval '30 days'),
    'dormant_14d', (select count(*) from (select phone, max(last_seen) ls from members group by phone) x where ls is null or ls < now() - interval '14 days'),
    'logging_since', (select min(at) from churn_log),
    'recent', (select coalesce(json_agg(json_build_object('at', z.at, 'kind', z.kind, 'nick', z.nickname, 'family', z.family_name, 'role', z.role,
                'account_deleted', z.phone is not null and z.phone not in (select phone from cur)) order by z.at desc), '[]'::json)
               from (select * from churn_log order by at desc limit 50) z),
    'daily', (select json_agg(json_build_object('day', d::date, 'n', (select count(*) from churn_log c where c.kind <> 'family_deleted' and (c.at at time zone 'Asia/Seoul')::date = d::date)) order by d)
              from generate_series((now() at time zone 'Asia/Seoul')::date - 29, (now() at time zone 'Asia/Seoul')::date, interval '1 day') d)
  ) into r;
  return r;
end $$;
grant execute on function public.admin_churn() to authenticated;
