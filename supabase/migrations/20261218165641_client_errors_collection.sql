create table if not exists public.client_errors (
  id bigint generated always as identity primary key,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  hits int not null default 1,
  user_id uuid,
  app_ver text,
  platform text,
  kind text,
  where_at text,
  msg text,
  stack text,
  page text,
  ua text,
  sig text not null
);
alter table public.client_errors enable row level security;
create index if not exists idx_client_errors_sig on public.client_errors (sig, last_at desc);
create index if not exists idx_client_errors_last on public.client_errors (last_at desc);
revoke all on public.client_errors from anon, authenticated;

-- 앱 에러 수집: 같은 에러(버전+종류+위치+메시지+사용자)는 1시간 안이면 횟수만 올림. 남용 방지 상한 있음.
create or replace function public.log_client_errors(p_items jsonb, p_ver text default null, p_platform text default null, p_ua text default null)
returns void language plpgsql security definer set search_path to 'public'
as $f$
declare it jsonb; n int := 0; s text; uid uuid := auth.uid(); v text := left(coalesce(p_ver,''), 40); pl text := left(coalesce(p_platform,''), 20);
begin
  if jsonb_typeof(p_items) <> 'array' then return; end if;
  if (select count(*) from client_errors where last_at > now() - interval '1 minute') >= 300 then return; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    n := n + 1; exit when n > 30;
    s := md5(v || '|' || coalesce(it->>'k','') || '|' || left(coalesce(it->>'w',''),200) || '|' || left(coalesce(it->>'m',''),300) || '|' || coalesce(uid::text, left(coalesce(p_ua,''),120)));
    update client_errors set hits = hits + 1, last_at = now() where sig = s and last_at > now() - interval '1 hour';
    if not found then
      insert into client_errors(user_id, app_ver, platform, kind, where_at, msg, stack, page, ua, sig)
      values (uid, v, pl, left(coalesce(it->>'k',''),20), left(coalesce(it->>'w',''),200), left(coalesce(it->>'m',''),500),
              left(coalesce(it->>'s',''),3000), left(coalesce(it->>'u',''),200), left(coalesce(p_ua,''),300), s);
    end if;
  end loop;
end $f$;
revoke all on function public.log_client_errors(jsonb, text, text, text) from public;
grant execute on function public.log_client_errors(jsonb, text, text, text) to anon, authenticated;
