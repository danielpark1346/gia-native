-- 엄마·아빠가 남이 만든 묶음을 우리 스페이스에서 숨기기 (함수는 sticker_z_gift_rules 에서 마저 정함)
alter table public.sticker_packs add column if not exists space_hidden boolean not null default false, add column if not exists space_hidden_by uuid, add column if not exists space_hidden_at timestamptz;
create or replace function public.sticker_is_parent(p_family uuid) returns boolean language sql stable security definer set search_path to 'public' as $function$
  select exists (select 1 from members m where m.family_id = p_family and m.user_id = auth.uid() and m.role = 'parent');
$function$;
revoke all on function public.sticker_is_parent(uuid) from public, anon;
do $do$ declare s text; t text; begin
  s := pg_get_functiondef('public.can_see_photo(text)'::regprocedure);
  t := replace(s, 'and not k.hidden and sticker_use_ok(k.share, k.created_by, k.family_id, m.role, m.chon)', 'and not k.hidden and (not k.space_hidden or k.created_by = auth.uid() or m.role = ''parent'') and sticker_use_ok(k.share, k.created_by, k.family_id, m.role, m.chon)');
  if t = s then raise exception 'can_see_photo: 바꿀 곳을 못 찾음'; end if; execute t;
end $do$;
