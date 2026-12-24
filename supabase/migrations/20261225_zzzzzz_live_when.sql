-- 잠금화면 큰 카드를 언제 띄울지: 항상(all) · 수유 중에만(feed). 폰(위젯 열쇠)마다 따로 정함
alter table public.widget_tokens add column if not exists live_feed boolean not null default false;
do $do$
declare f text; g text;
begin
  -- live_token: 앱이 고른 것을 받아 적음
  f := pg_get_functiondef('public.live_token(text,text,text,uuid,integer)'::regprocedure);
  if position('live_feed' in f) = 0 then
    g := replace(f, $a$  if p_apns is null or length(p_apns) not between$a$, $a$  if p_kind in ('feed', 'all') then update widget_tokens set live_feed = (p_kind = 'feed') where id = c.token_id and live_feed is distinct from (p_kind = 'feed'); return jsonb_build_object('ok', true); end if;
  if p_apns is null or length(p_apns) not between$a$);
    if g = f then raise exception 'live_token'; end if; execute g;
  end if;
  -- live_plan: '수유 중에만'인 폰은 수유가 끝나면 카드를 치움
  f := pg_get_functiondef('public.live_plan(uuid,uuid)'::regprocedure);
  if position('live_feed' in f) = 0 then
    g := replace(f, 'select w.id, w.user_id, m.side from', 'select w.id, w.user_id, m.side, w.live_feed from');
    if g = f then raise exception 'live_plan 1'; end if; f := g;
    g := replace(f, $a$    -- 떠 있는 카드가 있으면 그 카드를 바꿈.$a$, $a$    if t.live_feed and st is null then
      if u.id is not null then
        update live_tokens set off_at = now() where id = u.id;
        out := out || jsonb_build_object('apns', u.apns, 'event', 'end', 'baby', p_baby, 'state', jsonb_build_object('j', v::text, 'ml', ml));
      end if;
      continue;
    end if;
    -- 떠 있는 카드가 있으면 그 카드를 바꿈.$a$);
    if g = f then raise exception 'live_plan 2'; end if; execute g;
  end if;
end $do$;
