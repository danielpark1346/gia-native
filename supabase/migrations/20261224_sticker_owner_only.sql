create or replace function public.sticker_can_edit(p_id uuid) returns boolean language sql stable security definer set search_path to 'public' as $function$
  -- 이모티콘 묶음은 만든(구매한) 사람만 고치고 없앰. 그 사람이 이 스페이스를 나갔으면 그때만 부모가 정리할 수 있음
  select exists (select 1 from sticker_packs k join members m on m.family_id = k.family_id and m.user_id = auth.uid()
    where k.id = p_id and not k.hidden and (
      (is_my_uid(k.created_by) and (m.role = 'parent' or coalesce(m.chon, 99) < 99))
      or (m.role = 'parent' and not exists (select 1 from members o where o.family_id = k.family_id and o.user_id = k.created_by and (o.role = 'parent' or coalesce(o.chon, 99) < 99)))));
$function$;
do $do$ declare s text; t text; begin
  s := pg_get_functiondef('public.my_sticker_packs()'::regprocedure);
  t := replace(s, 'bool_or(m.role = ''parent'' or (k.created_by = auth.uid() and coalesce(m.chon, 99) < 99))', 'sticker_can_edit(k.id)');
  if t = s then raise exception 'my_sticker_packs: 바꿀 곳을 못 찾음'; end if; execute t;
end $do$;
