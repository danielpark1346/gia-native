-- 받은 초대 목록에 아기 이름(성 없이 저장된 baby_first)도 같이. 앱이 "박" 같은 성을 추측해서 떼지 않게.
create or replace function public.my_pending_invites()
returns json language sql stable security definer set search_path to 'public' as $function$
  with myphone as (select phone from members where user_id=auth.uid() limit 1)
  select coalesce((select json_agg(row_to_json(t))
    from (
      select i.family_id, f.baby_name, f.baby_first, i.label, i.role, i.chon, i.side
      from invites i join families f on f.id = i.family_id, myphone p
      where i.phone = p.phone
        and not exists (select 1 from members m where m.user_id=auth.uid() and m.family_id=i.family_id)
    ) t), '[]'::json);
$function$;
