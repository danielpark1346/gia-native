-- 나모 앨범 테마: 매달 서버가 다음 달 테마 10개를 만들어 넣음. 앱은 받아서 자기 안의 틀에 입혀 그림
create table if not exists public.album_themes (k text primary key, month text not null check (month ~ '^20\d\d-(0[1-9]|1[0-2])$'), d jsonb not null, w jsonb, live boolean not null default true, created_at timestamptz not null default now());
alter table public.album_themes enable row level security;
create index if not exists album_themes_month on public.album_themes (month);
revoke all on public.album_themes from anon, authenticated;
-- 앱이 받는 목록. open: 그달 1일부터 나옴(시즌 테마는 시즌 날짜를 따름)
create or replace function public.album_themes() returns jsonb language sql stable security definer set search_path to 'public', 'pg_temp' as $function$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('k', t.k, 'd', t.d, 'w', t.w, 'open', t.month || '-01')) order by t.month, t.created_at, t.k), '[]'::jsonb) from (select * from album_themes where live order by month desc, k limit 260) t where auth.uid() is not null;
$function$;
create or replace function public.theme_put(p_month text, p_items jsonb) returns integer language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
declare n int; begin insert into album_themes (k, month, d, w) select x->>'k', p_month, x->'d', nullif(x->'w', 'null'::jsonb) from jsonb_array_elements(p_items) x on conflict (k) do nothing; get diagnostics n = row_count; return n; end $function$;
create or replace function public.theme_cost(p_model text, p_in integer, p_out integer, p_cost numeric) returns void language sql security definer set search_path to 'public', 'pg_temp' as $function$
  insert into ai_chat_daily (day, model, n, errs, tok_in, tok_out, cost_usd) values ((now() at time zone 'Asia/Seoul')::date, p_model, 1, 0, p_in, p_out, p_cost)
  on conflict (day, model) do update set n = ai_chat_daily.n + 1, tok_in = ai_chat_daily.tok_in + excluded.tok_in, tok_out = ai_chat_daily.tok_out + excluded.tok_out, cost_usd = ai_chat_daily.cost_usd + excluded.cost_usd;
$function$;
-- 하루 한 번 봄: 이번 달 것이 모자라거나, 24일부터는 다음 달 것이 모자라면 만들게 함 (안 되면 다음 날 다시)
create or replace function private.theme_kick() returns text language plpgsql security definer set search_path to 'public', 'extensions', 'pg_temp' as $function$
declare v_secret text; t date := (now() at time zone 'Asia/Seoul')::date; m text; begin
  select hook_secret into v_secret from push_config where id = 1; if v_secret is null then return null; end if;
  select q into m from (values (to_char(t, 'YYYY-MM'), true), (to_char(t + interval '1 month', 'YYYY-MM'), extract(day from t) >= 24)) v(q, due) where due and q >= '2027-01' and (select count(*) from album_themes a where a.month = q) < 10 order by q limit 1;
  if m is null then return null; end if;
  perform net.http_post(url := 'https://xrnlmqfcojiupshfuhdc.supabase.co/functions/v1/theme-make', body := jsonb_build_object('month', m), headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret), timeout_milliseconds := 140000); return m;
end $function$;
revoke all on function public.album_themes(), public.theme_put(text, jsonb), public.theme_cost(text, integer, integer, numeric), private.theme_kick() from public, anon, authenticated;
grant execute on function public.album_themes() to authenticated;
grant execute on function public.theme_put(text, jsonb), public.theme_cost(text, integer, integer, numeric) to service_role;
select cron.schedule('gia-theme-make', '50 19 * * *', 'select private.theme_kick()');
-- 앨범 사진 찾기: 1년치처럼 많으면 최근 것만이 아니라 날마다 고르게 600장까지. n 은 모두 몇 장인지
do $do$
declare f text; g text; begin
  f := pg_get_functiondef('public.ai_find(text,timestamptz,timestamptz,uuid)'::regprocedure); if position('row_number()' in f) > 0 then return; end if;
  g := replace(f, $a$ order by z.at desc limit 400) q)) into r;$a$, $a$ order by row_number() over (partition by z.d order by z.likes desc, md5(z.path)), md5(z.path) limit 600) q),
      'n', (select count(*) from posts p join post_photos x on x.post_id = p.id where p.family_id = v_fam and coalesce(x.kind, 'image') <> 'video' and coalesce(x.taken_at, (p.taken_on + time '12:00') at time zone 'Asia/Seoul') >= p_from and coalesce(x.taken_at, (p.taken_on + time '12:00') at time zone 'Asia/Seoul') < p_to)) into r;$a$);
  if g = f then raise exception 'ai_find album'; end if; execute g;
end $do$;
