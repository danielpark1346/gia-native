create or replace function public.all_spaces()
returns json language sql stable security definer set search_path to 'public' as $function$
  select case when is_god() then coalesce((
    select json_agg(row_to_json(t) order by t.baby_name)
    from (
      select f.id as family_id, f.baby_name, f.invite_code,
             (select count(*) from members m where m.family_id = f.id) as member_cnt
      from families f
    ) t), '[]'::json)
  else '[]'::json end;
$function$;
