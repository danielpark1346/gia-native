-- 수유 타이머: 엄마·아빠는 아기마다 하나를 같이 씀. '가족'(할머니 등)은 사람마다 자기 타이머(남에게 안 보임). 친척·친구는 없음
create or replace function private.ft_key(p_family uuid, p_baby uuid, p_user uuid) returns uuid language sql stable security definer set search_path to 'public' as $function$
  select case when exists (select 1 from members m where m.user_id = p_user and m.family_id = p_family and m.role = 'parent') then p_baby
    else md5('own:' || p_baby::text || ':' || p_user::text)::uuid end;
$function$;
create or replace function private.ft_view(p_family uuid, p_baby uuid, p_user uuid) returns jsonb language sql stable security definer set search_path to 'public' as $function$
  select private.ft_view(p_family, private.ft_key(p_family, p_baby, p_user));
$function$;
revoke all on function private.ft_key(uuid, uuid, uuid), private.ft_view(uuid, uuid, uuid) from public, anon, authenticated;
do $do$ declare s text; r record; begin
  for r in select * from (values
    ('private', 'ft_act', 'declare r feed_timers;', 'declare v_key uuid := private.ft_key(p_family, p_baby, p_user); r feed_timers;'),
    ('private', 'ft_act', 'insert into feed_timers (baby_id, family_id) values (p_baby, p_family)', 'insert into feed_timers (baby_id, family_id) values (v_key, p_family)'),
    ('private', 'ft_act', 'from feed_timers where baby_id = p_baby', 'from feed_timers where baby_id = v_key'),
    ('private', 'ft_act', 'last_tap = coalesce(p_tap, last_tap) where baby_id = p_baby', 'last_tap = coalesce(p_tap, last_tap) where baby_id = v_key'),
    ('private', 'widget_view', 'private.ft_view(p_family, b.id)', 'private.ft_view(p_family, b.id, p_user)'),
    ('public', 'feed_timer_get', 'from feed_timers where baby_id = p_baby and', 'from feed_timers where baby_id = private.ft_key(v_fam, p_baby, auth.uid()) and'),
    ('public', 'feed_timer_set', 'values (p_baby, v_fam, ''epoch'')', 'values (private.ft_key(v_fam, p_baby, auth.uid()), v_fam, ''epoch'')'),
    ('public', 'feed_timer_set', 'from feed_timers where baby_id = p_baby for update', 'from feed_timers where baby_id = private.ft_key(v_fam, p_baby, auth.uid()) for update'),
    ('public', 'feed_timer_set', 'updated_at = v_at where baby_id = p_baby', 'updated_at = v_at where baby_id = private.ft_key(v_fam, p_baby, auth.uid())')) v(sc, fn, a, b) loop
    select pg_get_functiondef(p.oid) into s from pg_proc p where p.pronamespace = r.sc::regnamespace and p.proname = r.fn;
    if position(r.a in s) = 0 then raise exception '%: 바꿀 곳을 못 찾음', r.fn; end if; execute replace(s, r.a, r.b);
  end loop;
end $do$;
