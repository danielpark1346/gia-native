
create table if not exists public.sms_log (
  id bigint generated always as identity primary key,
  phone text, ok boolean default true, at timestamptz not null default now()
);
alter table public.sms_log enable row level security;
revoke all on public.sms_log from anon, authenticated;

create or replace function public.log_sms_send(p_phone text, p_ok boolean default true) returns void
language plpgsql security definer set search_path to 'public' as $$
declare d text := regexp_replace(coalesce(p_phone,''), '\D', '', 'g');
begin
  if d like '82%' then d := '0' || substr(d, 3); end if;
  if length(d) < 10 or d in ('<PHONE>') then return; end if;   -- 심사용 테스트 번호는 실제 문자 안 나감
  -- 같은 번호 10초 안 중복 기록 방지
  if exists (select 1 from sms_log where phone = d and at > now() - interval '10 seconds') then return; end if;
  insert into sms_log(phone, ok) values (d, coalesce(p_ok, true));
end $$;
grant execute on function public.log_sms_send(text, boolean) to anon, authenticated;

create or replace function public.admin_sms() returns json
language plpgsql stable security definer set search_path to 'public' as $$
declare r json; m0 timestamptz := date_trunc('month', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
begin
  if not admin_ok() then raise exception 'forbidden'; end if;
  select json_build_object(
    'month', (select count(*) from sms_log where ok and at >= m0),
    'month_fail', (select count(*) from sms_log where not ok and at >= m0),
    'd30', (select count(*) from sms_log where ok and at > now() - interval '30 days'),
    'today', (select count(*) from sms_log where ok and (at at time zone 'Asia/Seoul')::date = (now() at time zone 'Asia/Seoul')::date),
    'since', (select min(at) from sms_log),
    'month_start', m0,
    'top', (select coalesce(json_agg(json_build_object('phone', phone, 'n', n) order by n desc), '[]'::json)
            from (select phone, count(*) n from sms_log where at >= m0 group by phone order by n desc limit 5) t)
  ) into r;
  return r;
end $$;
grant execute on function public.admin_sms() to authenticated;
