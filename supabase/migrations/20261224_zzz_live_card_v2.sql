-- 잠금화면 큰 카드 손질: 아기 이름은 보내지 않음(둘 이상이면 첫째·둘째로) · 오래된 카드는 다음 수유 때 새로 · 앱이 '떠 있는 카드 없음'을 알려 줌
create or replace function public.live_plan(p_family uuid, p_baby uuid) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare t record; u record; s record; v jsonb; out jsonb := '[]'; st bigint; ml int; w text;
begin
  for t in select w.id, w.user_id, m.side from widget_tokens w join members m on m.user_id = w.user_id and m.family_id = w.family_id and m.role = 'parent'
            where w.family_id = p_family and w.revoked_at is null and exists (select 1 from live_tokens l where l.token_id = w.id and l.off_at is null) loop
    v := private.widget_view(t.id, t.user_id, p_family, true, 0, coalesce(t.side, 'B'), p_baby);
    if coalesce((v->>'ok')::boolean, false) is not true then continue; end if;
    select (array['첫째', '둘째', '셋째', '넷째', '다섯째', '여섯째', '일곱째', '여덟째'])[x.n] into w
      from jsonb_array_elements(case when jsonb_typeof(v->'babies') = 'array' then v->'babies' else '[]' end) with ordinality x(b, n) where x.b->>'id' = p_baby::text;
    v := ((v - 'babies' - 'undo' - 'v' - 'now') #- '{baby,name}') || jsonb_build_object('who', coalesce(w, ''));
    st := (v->'timer'->>'start')::bigint; ml := least(300, greatest(10, coalesce((round((v->'bottle'->>'ml')::numeric / 10) * 10)::int, 60)));
    select * into u from live_tokens where token_id = t.id and kind = 'update' and baby_id = p_baby and off_at is null and created_at > now() - interval '8 hours' order by created_at desc limit 1;
    select * into s from live_tokens where token_id = t.id and kind = 'start' and off_at is null order by created_at desc limit 1;
    -- 떠 있는 카드가 있으면 그 카드를 바꿈. 단 5시간 넘은 카드는 곧 애플이 치우므로 다음 수유 때 새로 띄움
    if u.id is not null and not (u.created_at < now() - interval '5 hours' and st is not null and s.id is not null and s.last_start is distinct from st) then
      if st is not null and s.id is not null then update live_tokens set last_start = st where id = s.id and last_start is distinct from st; end if;
      out := out || jsonb_build_object('apns', u.apns, 'event', 'update', 'baby', p_baby, 'state', jsonb_build_object('j', v::text, 'ml', ml));
      continue;
    end if;
    if st is null or st < (extract(epoch from now()) * 1000)::bigint - 3 * 3600000 then continue; end if;
    if s.id is null or s.last_start is not distinct from st then continue; end if;
    update live_tokens set last_start = st where id = s.id;
    out := out || jsonb_build_object('apns', s.apns, 'event', 'start', 'baby', p_baby, 'os', s.os, 'state', jsonb_build_object('j', v::text, 'ml', ml));
  end loop;
  return out;
end $function$;
create or replace function public.live_token(p_token text, p_kind text, p_apns text default null, p_baby uuid default null, p_os integer default null) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare c record;
begin
  select * into c from private.widget_ctx(p_token);
  if c.token_id is null then return jsonb_build_object('ok', false, 'why', 'token'); end if;
  if p_kind = 'off' then update live_tokens set off_at = now() where token_id = c.token_id and off_at is null; return jsonb_build_object('ok', true); end if;
  -- 앱을 켰는데 떠 있는 카드가 하나도 없음 (앱이 꺼진 사이에 손으로 치움)
  if p_kind = 'none' then update live_tokens set off_at = now() where token_id = c.token_id and kind = 'update' and off_at is null and created_at < now() - interval '1 minute'; return jsonb_build_object('ok', true); end if;
  if p_apns is null or length(p_apns) not between 32 and 400 or p_apns !~ '^[0-9a-f]+$' then return jsonb_build_object('ok', false, 'why', 'bad'); end if;
  if p_kind = 'gone' then update live_tokens set off_at = now() where apns = p_apns and token_id = c.token_id and off_at is null; return jsonb_build_object('ok', true); end if;
  if p_kind not in ('start', 'update') then return jsonb_build_object('ok', false, 'why', 'bad'); end if;
  if not c.is_parent then return jsonb_build_object('ok', false, 'why', 'role'); end if;
  if p_kind = 'update' and not exists (select 1 from babies where id = p_baby and family_id = c.family_id) then return jsonb_build_object('ok', false, 'why', 'baby'); end if;
  update live_tokens set off_at = now() where token_id = c.token_id and kind = p_kind and apns <> p_apns and off_at is null and (p_kind = 'start' or baby_id = p_baby);
  insert into live_tokens (token_id, user_id, family_id, kind, baby_id, apns, os) values (c.token_id, c.user_id, c.family_id, p_kind, case when p_kind = 'update' then p_baby end, p_apns, p_os)
    on conflict (apns) do update set token_id = excluded.token_id, user_id = excluded.user_id, family_id = excluded.family_id, baby_id = excluded.baby_id, os = excluded.os, off_at = null;
  if p_kind = 'update' then perform private.live_ping(c.family_id, p_baby); end if;   -- 카드가 뜨는 사이에 바뀐 것을 바로 맞춤
  return jsonb_build_object('ok', true);
end $function$;
