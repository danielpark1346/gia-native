-- 바깥 감시(Netlify, 5분마다)가 부르는 가벼운 확인: DB가 대답하는지, 알림이 10분 넘게 밀려 있는지. 숫자·내용은 안 알려줌
create or replace function public.health() returns jsonb language sql stable security definer set search_path to 'public', 'pg_temp' as $function$
  select jsonb_build_object('ok', exists (select 1 from families), 'push_late', exists (
    select 1 from notify_queue where done_at is null and greatest(created_at, coalesce(run_after, created_at)) between now() - interval '1 day' and now() - interval '10 minutes'))
$function$;
revoke all on function public.health() from public;
grant execute on function public.health() to anon, authenticated;
