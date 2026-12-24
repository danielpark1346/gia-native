-- 은행 상품 공시(금융감독원 금융상품한눈에)를 하루 한 번 받아 옴(fin-sync 함수). 공시 값을 보여 주기만 함
create table if not exists public.fin_products (
  id text primary key,                     -- 종류:회사:상품
  kind text not null,                      -- rent 전세대출 · mortgage 주택담보대출 · saving 적금
  bank text not null, name text not null,
  rate_lo numeric not null, rate_hi numeric,   -- 대출: 최저~최고 / 적금: 기본~우대 다 받았을 때
  term int,                                -- 적금 기준 개월
  detail text,                             -- 대출 한도 / 적금 가입 대상
  note text,                               -- 적금 우대 조건
  month text,                              -- 공시 연월
  family boolean not null default false,        -- 아이·출산·신혼 이야기가 조건 어디든 있음
  family_name boolean not null default false,   -- 상품 이름이나 가입 대상에 있음
  seen_at timestamptz not null default now(),
  gone boolean not null default false
);
create index if not exists fin_products_kind on public.fin_products (kind) where not gone;
alter table public.fin_products enable row level security;

create or replace function private.fin_sync_kick() returns void
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v_secret text;
begin
  select hook_secret into v_secret from push_config where id = 1;
  if v_secret is null then return; end if;
  perform net.http_post(url := 'https://xrnlmqfcojiupshfuhdc.supabase.co/functions/v1/fin-sync', body := jsonb_build_object('run', true),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret), timeout_milliseconds := 60000);
end $$;

-- 앱: 적금은 아이·가족 대상 먼저, 그다음 우대까지 받은 금리순 / 대출은 은행마다 공시 최저 금리가 가장 낮은 상품 하나씩
create or replace function public.fin_list(p_kind text default 'saving') returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when private.ai_fam() is null then null else jsonb_build_object(
    'kind', p_kind,
    'items', (select coalesce(jsonb_agg(to_jsonb(x) - 'rk' order by x.rk), '[]'::jsonb) from (
      select f.bank, f.name, f.rate_lo, f.rate_hi, f.term, left(f.detail, 90) as detail, f.month,
        row_number() over (order by case when p_kind = 'saving' then f.family_name::int * -1 end,
          case when p_kind = 'saving' then -coalesce(f.rate_hi, f.rate_lo) else f.rate_lo end, f.bank, f.name) as rk
      from (select p.*, row_number() over (partition by p.bank order by p.rate_lo, p.rate_hi, p.name) as bn from fin_products p where p.kind = p_kind and not p.gone) f
      where case when p_kind = 'saving' then f.family else f.bn = 1 end
      order by rk limit 8) x),
    'as_of', (select (extract(epoch from max(seen_at)) * 1000)::bigint from fin_products where kind = p_kind)) end
$$;
revoke all on function private.fin_sync_kick() from public, anon, authenticated;
revoke all on function public.fin_list(text) from public, anon;
grant execute on function public.fin_list(text) to authenticated;
select cron.schedule('gia-fin-sync', '35 19 * * *', 'select private.fin_sync_kick()');
