-- 나모 앨범: AI가 예쁜 사진을 고름. 사진을 보내는 것이라 따로 한 번 묻고(photos), 켠 사람에게만 작동. 다른 대화보다 높은 모델을 씀
alter table public.ai_consents add column if not exists photos boolean not null default false, add column if not exists photos_at timestamptz;
alter table public.ai_chat_config add column if not exists album_model text not null default 'claude-sonnet-5-6', add column if not exists album_in numeric not null default 2, add column if not exists album_out numeric not null default 10, add column if not exists album_daily int not null default 5;
alter table public.ai_chat_usage add column if not exists album int not null default 0;
create or replace function public.ai_consent(p_on boolean default null::boolean) returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
declare r ai_consents;
begin
  if auth.uid() is null then return null; end if;
  if p_on is not null then
    insert into ai_consents (user_id, family_id, chat, on_at, off_at) values (auth.uid(), (select m.family_id from members m where m.user_id = auth.uid() order by (m.family_id = active_family()) desc nulls last, (m.role = 'parent') desc, m.joined_at limit 1), p_on, case when p_on then now() end, case when not p_on then now() end)
    on conflict (user_id) do update set chat = p_on, data = ai_consents.data and p_on, photos = ai_consents.photos and p_on,
      on_at = case when p_on and not ai_consents.chat then now() else ai_consents.on_at end,
      off_at = case when not p_on and ai_consents.chat then now() else ai_consents.off_at end, updated_at = now();
  end if;
  select * into r from ai_consents where user_id = auth.uid();
  return jsonb_build_object('chat', coalesce(r.chat, false), 'asked', r.user_id is not null, 'at', r.on_at, 'data', coalesce(r.chat and r.data, false), 'dataAsked', r.data_at is not null, 'photos', coalesce(r.chat and r.photos, false), 'photosAsked', r.photos_at is not null);
end $function$;
create or replace function public.ai_consent_photos(p_on boolean) returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
begin
  if auth.uid() is null or p_on is null then return null; end if;
  update ai_consents set photos = p_on, photos_at = now(), updated_at = now() where user_id = auth.uid() and chat;
  return ai_consent();
end $function$;
create or replace function public.ai_album_begin(p_user uuid, p_family uuid) returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
declare c ai_chat_config; d date := (now() at time zone 'Asia/Seoul')::date; v_n int; v_usd numeric;
begin
  select * into c from ai_chat_config where id = 1;
  if c.id is null or not c.enabled then return jsonb_build_object('ok', false, 'why', 'off'); end if;
  if not exists (select 1 from members where user_id = p_user and family_id = p_family and role = 'parent') then return jsonb_build_object('ok', false, 'why', 'member'); end if;
  if not exists (select 1 from ai_consents where user_id = p_user and chat and photos) then return jsonb_build_object('ok', false, 'why', 'consent'); end if;
  select coalesce(sum(cost_usd), 0) into v_usd from ai_chat_usage where day = d;
  if v_usd >= c.usd_daily then return jsonb_build_object('ok', false, 'why', 'busy'); end if;
  insert into ai_chat_usage (user_id, family_id, day, n, album) values (p_user, p_family, d, 0, 1)
    on conflict (user_id, day) do update set album = ai_chat_usage.album + 1 where ai_chat_usage.album < c.album_daily returning album into v_n;
  if v_n is null then return jsonb_build_object('ok', false, 'why', 'daily', 'max', c.album_daily); end if;
  return jsonb_build_object('ok', true, 'model', c.album_model, 'price_in', c.album_in, 'price_out', c.album_out);
end $function$;
create or replace function public.ai_album_done(p_user uuid, p_model text, p_in integer, p_out integer, p_cost numeric, p_err boolean default false) returns void language sql security definer set search_path to 'public', 'pg_temp' as $function$
  update ai_chat_usage set tok_in = tok_in + coalesce(p_in, 0), tok_out = tok_out + coalesce(p_out, 0), cost_usd = cost_usd + coalesce(p_cost, 0), album = greatest(0, album - p_err::int)
   where user_id = p_user and day = (now() at time zone 'Asia/Seoul')::date;
  insert into ai_chat_daily (day, model, n, errs, tok_in, tok_out, cost_usd) values ((now() at time zone 'Asia/Seoul')::date, p_model, (not p_err)::int, p_err::int, coalesce(p_in, 0), coalesce(p_out, 0), coalesce(p_cost, 0))
  on conflict (day, model) do update set n = ai_chat_daily.n + excluded.n, errs = ai_chat_daily.errs + excluded.errs, tok_in = ai_chat_daily.tok_in + excluded.tok_in, tok_out = ai_chat_daily.tok_out + excluded.tok_out, cost_usd = ai_chat_daily.cost_usd + excluded.cost_usd;
$function$;
revoke all on function public.ai_consent_photos(boolean), public.ai_album_begin(uuid, uuid), public.ai_album_done(uuid, text, integer, integer, numeric, boolean) from public, anon, authenticated;
grant execute on function public.ai_consent_photos(boolean) to authenticated;
grant execute on function public.ai_album_begin(uuid, uuid), public.ai_album_done(uuid, text, integer, integer, numeric, boolean) to service_role;
