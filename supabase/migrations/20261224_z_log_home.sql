-- 친척으로 놀러 간 스페이스에서 잰 수유·수면 타이머를 내가 엄마·아빠인 스페이스의 아기에게 기록 (놀러 간 스페이스에는 안 남음)
create or replace function public.log_home(p_baby uuid, p_rows jsonb) returns integer language plpgsql security definer set search_path to 'public' as $function$
declare f uuid; x jsonb; s timestamptz; e timestamptz; n int := 0;
begin
  select b.family_id into f from babies b join members m on m.family_id = b.family_id and m.user_id = auth.uid() and m.role = 'parent' where b.id = p_baby limit 1;
  if auth.uid() is null or f is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) not between 1 and 2 then raise exception 'bad_rows'; end if;
  for x in select * from jsonb_array_elements(p_rows) loop
    if coalesce(x->>'kind', '') not in ('breast', 'formula', 'pumped', 'sleep') then raise exception 'bad_kind'; end if;
    s := (x->>'started_at')::timestamptz; e := (x->>'ended_at')::timestamptz;
    if s is null or e is null or e < s or s < now() - interval '3 days' or e > now() + interval '10 minutes' then raise exception 'bad_time'; end if;
    insert into baby_logs (kind, started_at, ended_at, left_sec, right_sec, amount_ml, detail, created_by, family_id, baby_id, max_chon)
      values (x->>'kind', s, e, least(greatest((x->>'left_sec')::int, 0), 86400), least(greatest((x->>'right_sec')::int, 0), 86400),
        case when (x->>'amount_ml')::int between 1 and 1000 then (x->>'amount_ml')::int end, case when x->>'detail' in ('L', 'R') then x->>'detail' end, auth.uid(), f, p_baby, 99);
    n := n + 1;
  end loop;
  return n;
end $function$;
revoke all on function public.log_home(uuid, jsonb) from public, anon;
grant execute on function public.log_home(uuid, jsonb) to authenticated;
