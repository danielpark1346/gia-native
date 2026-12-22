-- 다시 로그인해서 계정이 바뀐 것(같은 번호가 같은 가족에 그대로 있음)을 '내보내짐'으로 세지 않기. 기록은 지우지 않고 표시만 함
alter table public.churn_log add column if not exists relinked boolean not null default false;

create or replace function public.log_member_removed() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  insert into churn_log(phone, user_id, family_id, family_name, role, nickname, kind, relinked)
  values (old.phone, old.user_id, old.family_id,
          (select coalesce(baby_name, name) from families where id = old.family_id),
          old.role, old.nickname,
          case when auth.uid() is null then 'system' when auth.uid() = old.user_id then 'self' else 'removed' end,
          exists (select 1 from members m where m.family_id = old.family_id and m.phone = old.phone and m.user_id <> old.user_id));
  return old;
exception when others then return old;
end $$;

-- 옛 계정을 지운 뒤 같은 작업 안에서 새 계정이 들어오는 순서도 있음
create or replace function public.churn_mark_relink() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  update churn_log set relinked = true where at = now() and phone = new.phone and family_id = new.family_id and not relinked;
  return new;
exception when others then return new;
end $$;
revoke all on function public.churn_mark_relink() from public, anon, authenticated;
create or replace trigger churn_relink_on_insert after insert on public.members for each row execute function public.churn_mark_relink();

update public.churn_log c set relinked = true
where exists (select 1 from public.members m where m.family_id = c.family_id and m.phone = c.phone and m.user_id <> c.user_id and m.joined_at = c.at);

create or replace function public.admin_churn() returns json language plpgsql stable security definer set search_path to 'public' as $$
declare r json;
begin
  if not admin_ok() then raise exception 'forbidden'; end if;
  with cl as (select * from churn_log where not relinked),
  cur as (select distinct phone from members where phone is not null),
  ever as (select phone from cur union select phone from identity_log where phone is not null union select phone from churn_log where phone is not null),
  gone as (select phone from ever except select phone from cur),
  c30 as (select distinct phone from cl where at > now() - interval '30 days' and phone is not null and phone not in (select phone from cur))
  select json_build_object(
    'ever', (select count(*) from ever),
    'current', (select count(*) from cur),
    'gone_total', (select count(*) from gone),
    'gone_30d', (select count(*) from c30),
    'left_family_30d', (select count(*) from cl where at > now() - interval '30 days' and kind in ('self','removed') and phone in (select phone from cur)),
    'removed_30d', (select count(*) from cl where at > now() - interval '30 days' and kind = 'removed'),
    'families_deleted_30d', (select count(*) from cl where at > now() - interval '30 days' and kind = 'family_deleted'),
    'dormant_30d', (select count(*) from (select phone, max(last_seen) ls from members group by phone) x where ls is null or ls < now() - interval '30 days'),
    'dormant_14d', (select count(*) from (select phone, max(last_seen) ls from members group by phone) x where ls is null or ls < now() - interval '14 days'),
    'logging_since', (select min(at) from churn_log),
    'recent', (select coalesce(json_agg(json_build_object('at', z.at, 'kind', z.kind, 'nick', z.nickname, 'family', z.family_name, 'role', z.role,
                'account_deleted', z.phone is not null and z.phone not in (select phone from cur)) order by z.at desc), '[]'::json)
               from (select * from cl order by at desc limit 50) z),
    'daily', (select json_agg(json_build_object('day', d::date, 'n', (select count(*) from cl c where c.kind <> 'family_deleted' and (c.at at time zone 'Asia/Seoul')::date = d::date)) order by d)
              from generate_series((now() at time zone 'Asia/Seoul')::date - 29, (now() at time zone 'Asia/Seoul')::date, interval '1 day') d)
  ) into r;
  return r;
end $$;
