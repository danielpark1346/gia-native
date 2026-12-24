-- 이모티콘 묶음마다 쓸 수 있는 사람: all 친구까지(그 스페이스를 보는 동안만) · family 가족·친척까지 · parents 엄마·아빠만 · me 나만. 만든 사람은 늘 쓸 수 있음
alter table public.sticker_packs add column if not exists share text not null default 'all';
alter table public.sticker_packs add constraint sticker_packs_share_ok check (share in ('all', 'family', 'parents', 'me'));
create or replace function public.sticker_can_edit(p_id uuid) returns boolean language sql stable security definer set search_path to 'public' as $function$
  select exists (select 1 from sticker_packs k join members m on m.family_id = k.family_id and m.user_id = auth.uid()
    where k.id = p_id and not k.hidden and (
      ((k.created_by = auth.uid() or is_my_uid(k.created_by)) and (m.role = 'parent' or coalesce(m.chon, 99) < 99))
      or (m.role = 'parent' and not exists (select 1 from members o where o.family_id = k.family_id and o.user_id = k.created_by and (o.role = 'parent' or coalesce(o.chon, 99) < 99)))));
$function$;
create or replace function public.sticker_use_ok(p_share text, p_owner uuid, p_family uuid, p_role text, p_chon integer) returns boolean language sql stable security definer set search_path to 'public' as $function$
  select p_owner = auth.uid() or case p_share when 'me' then false when 'parents' then p_role = 'parent'
    when 'family' then p_role = 'parent' or coalesce(p_chon, 99) < 99
    else p_role = 'parent' or coalesce(p_chon, 99) < 99 or p_family = my_family() end;
$function$;
create or replace function public.sticker_pack_share(p_id uuid, p_share text default null) returns text language plpgsql security definer set search_path to 'public' as $function$
begin
  if not sticker_can_edit(p_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_share is not null then
    if p_share not in ('all', 'family', 'parents', 'me') then raise exception 'bad_share'; end if;
    update sticker_packs set share = p_share where id = p_id;
  end if;
  return (select share from sticker_packs where id = p_id);
end $function$;
revoke all on function public.sticker_pack_share(uuid, text) from public, anon;
grant execute on function public.sticker_pack_share(uuid, text) to authenticated;
revoke all on function public.sticker_use_ok(text, uuid, uuid, text, integer) from public, anon;
do $do$ declare s text; t text; begin
  s := pg_get_functiondef('public.my_sticker_packs()'::regprocedure);
  t := replace(s, '(m.role = ''parent'' or coalesce(m.chon, 99) < 99 or k.family_id = my_family())', 'sticker_use_ok(k.share, k.created_by, k.family_id, m.role, m.chon)');
  if t = s then raise exception 'my_sticker_packs: 바꿀 곳을 못 찾음'; end if; execute t;
  s := pg_get_functiondef('public.can_see_photo(text)'::regprocedure);
  t := replace(s, '(m.role = ''parent'' or coalesce(m.chon, 99) < 99 or k.family_id = my_family())', 'sticker_use_ok(k.share, k.created_by, k.family_id, m.role, m.chon)');
  if t = s then raise exception 'can_see_photo: 바꿀 곳을 못 찾음'; end if; execute t;
end $do$;
