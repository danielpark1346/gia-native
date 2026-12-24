-- 태어나기 전 아기: 출산 예정일 (baby_birth 가 비어 있고 due_date 가 있으면 '태어나기 전')
alter table public.babies add column if not exists due_date date;

create or replace function public.set_baby_due(p_id uuid, p_due date) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not is_parent() then raise exception 'forbidden'; end if;
  if p_due is not null and (p_due < current_date - 60 or p_due > current_date + 330) then raise exception 'bad_due'; end if;
  update public.babies set due_date = p_due where id = p_id and family_id = my_family();
end $$;
revoke all on function public.set_baby_due(uuid, date) from public, anon;
grant execute on function public.set_baby_due(uuid, date) to authenticated;

create or replace function public.get_babies() returns json
language sql stable security definer set search_path to 'public' as $function$
  select coalesce((select json_agg(row_to_json(t) order by t.sort, t.created_at)
    from (select id, baby_first, baby_surname, baby_name, baby_gender, baby_birth, due_date, baby_photo, feed_interval_min, feed_alarm, sort, created_at from public.babies where family_id = my_family()) t), '[]'::json)
  where is_member();
$function$;
