-- ① 이모티콘을 만든 뒤 어느 집 것으로 할지 고름(친척이면서 자기 집 부모인 사람 포함) ② 한 번 만든 묶음은 빼기만 됨(새로 넣기·이름 바꾸기 없음)
create or replace function public.sticker_pack_save_to(p_family uuid, p_name text, p_paths text[]) returns uuid language plpgsql security definer set search_path to 'public' as $function$
declare rid uuid; p text;
begin
  if not exists (select 1 from members m where m.user_id = auth.uid() and m.family_id = p_family and (m.role = 'parent' or coalesce(m.chon, 99) < 99)) then raise exception 'forbidden' using errcode = '42501'; end if;
  if (select count(*) from sticker_packs k where k.family_id = p_family and not k.hidden) >= 30 then raise exception '스티커 묶음은 30개까지 만들 수 있어요'; end if;
  if coalesce(cardinality(p_paths), 0) = 0 then raise exception '스티커를 하나 이상 넣어주세요'; end if;
  if cardinality(p_paths) > 60 then raise exception '한 묶음에 60개까지 넣을 수 있어요'; end if;
  foreach p in array p_paths loop if p is null or p not like auth.uid()::text || '/stickers/%' then raise exception 'bad_path'; end if; end loop;
  insert into sticker_packs(family_id, name, paths, created_by) values (p_family, left(btrim(p_name), 20), p_paths, auth.uid()) returning sticker_packs.id into rid;
  return rid;
end $function$;
do $do$ declare s text; t text; begin
  s := pg_get_functiondef('public.sticker_pack_save(uuid,text,text[])'::regprocedure);
  t := replace(s, 'if p is null or not (p = any(old) or p like auth.uid()::text || ''/stickers/%'') then raise exception ''bad_path''; end if;', 'if p is null or (p_id is not null and not p = any(old)) or (p_id is null and p not like auth.uid()::text || ''/stickers/%'') then raise exception ''bad_path''; end if;   -- 만든 묶음은 빼기만 되고 새로 넣지 못함');
  if t = s then raise exception 'save 1: 바꿀 곳을 못 찾음'; end if; s := t;
  t := replace(s, 'update sticker_packs k set name = left(btrim(p_name), 20), paths = p_paths where', 'update sticker_packs k set paths = p_paths where');
  if t = s then raise exception 'save 2: 바꿀 곳을 못 찾음'; end if; execute t;
end $do$;
