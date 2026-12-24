-- 이모티콘 묶음 규칙: 선물이면 그 스페이스 것(엄마·아빠가 관리), 아니면 결제한 사람 것(내보내지면 스페이스에서 사라지고 본인은 계속 씀)
alter table public.sticker_packs add column if not exists owner_hidden boolean not null default false, add column if not exists gift boolean not null default false, add column if not exists gift_at timestamptz;
create index if not exists sticker_packs_by on public.sticker_packs (created_by) where not hidden;
create or replace function public.sticker_can_edit(p_id uuid) returns boolean language sql stable security definer set search_path to 'public' as $function$
  select exists (select 1 from sticker_packs k where k.id = p_id and not k.hidden
    and case when k.gift then sticker_is_parent(k.family_id) else k.created_by = auth.uid() or is_my_uid(k.created_by) end);
$function$;
create or replace function public.my_sticker_packs() returns table(id uuid, family_id uuid, name text, paths text[], can_edit boolean) language sql stable security definer set search_path to 'public' as $function$
  with a as (
    select k.id from sticker_packs k where k.created_by = auth.uid() and not k.hidden and not k.gift
    union
    select k.id from members m join sticker_packs k on k.family_id = m.family_id
     where m.user_id = auth.uid() and not k.hidden and not k.space_hidden
       and (k.gift or exists (select 1 from members o where o.family_id = k.family_id and o.user_id = k.created_by))
       and sticker_use_ok(k.share, case when k.gift then null else k.created_by end, k.family_id, m.role, m.chon))
  select k.id, k.family_id, k.name, k.paths, sticker_can_edit(k.id) from sticker_packs k join a on a.id = k.id
   where not k.owner_hidden order by (k.family_id = my_family()) desc nulls last, k.created_at;
$function$;
create or replace function public.sticker_pack_space_hide(p_id uuid, p_on boolean) returns boolean language plpgsql security definer set search_path to 'public' as $function$
declare k sticker_packs%rowtype; own boolean; par boolean;
begin
  select * into k from sticker_packs where id = p_id and not hidden;
  own := coalesce(sticker_can_edit(p_id), false); par := k.id is not null and coalesce(sticker_is_parent(k.family_id), false);
  if k.id is null or p_on is null or not (own or par) then raise exception 'forbidden' using errcode = '42501'; end if;
  if own then update sticker_packs set owner_hidden = p_on where id = p_id; end if;   -- 주인이 숨기면 모두에게서 사라짐
  if par and (not own or not p_on) then   -- 엄마·아빠가 남의 것을 숨기면 결제한 사람만 계속 씀
    update sticker_packs set space_hidden = p_on, space_hidden_by = case when p_on then auth.uid() end, space_hidden_at = case when p_on then now() end where id = p_id;
  end if;
  return p_on;
end $function$;
create or replace function public.sticker_space_hidden() returns jsonb language sql stable security definer set search_path to 'public' as $function$
  with a as (
    select k.id from sticker_packs k where k.created_by = auth.uid() and not k.hidden and not k.gift and k.owner_hidden
    union
    select k.id from members m join sticker_packs k on k.family_id = m.family_id
     where m.user_id = auth.uid() and m.role = 'parent' and not k.hidden
       and case when k.gift then k.owner_hidden else k.space_hidden and not k.owner_hidden and k.share <> 'me'
         and exists (select 1 from members o where o.family_id = k.family_id and o.user_id = k.created_by) end)
  select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'n', cardinality(k.paths), 'path', k.paths[1], 'mine', not k.gift and k.created_by = auth.uid(), 'gift', k.gift, 'family_id', k.family_id,
      'space', (select f.baby_name from families f where f.id = k.family_id),
      'by', (select o.nickname from members o where o.family_id = k.family_id and o.user_id = k.created_by limit 1)) order by k.created_at desc), '[]'::jsonb)
    from sticker_packs k join a on a.id = k.id;
$function$;
create or replace function public.sticker_pack_info(p_id uuid) returns jsonb language sql stable security definer set search_path to 'public' as $function$
  select jsonb_build_object('mine', sticker_can_edit(k.id), 'parent', sticker_is_parent(k.family_id), 'share', k.share, 'hidden', k.space_hidden, 'gift', k.gift,
      'can_share', k.gift or exists (select 1 from members m where m.family_id = k.family_id and m.user_id = auth.uid() and (m.role = 'parent' or coalesce(m.chon, 99) < 99)),
      'by', (select m.nickname from members m where m.family_id = k.family_id and m.user_id = k.created_by limit 1), 'space', (select f.baby_name from families f where f.id = k.family_id))
    from sticker_packs k where k.id = p_id and not k.hidden and (sticker_can_edit(k.id) or sticker_is_parent(k.family_id));
$function$;
create or replace function public.sticker_pack_share(p_id uuid, p_share text default null) returns text language plpgsql security definer set search_path to 'public' as $function$
declare k sticker_packs%rowtype;
begin
  if not sticker_can_edit(p_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into k from sticker_packs where id = p_id;
  if p_share is not null then
    if p_share not in ('all', 'family', 'parents', 'me') or (k.gift and p_share = 'me') then raise exception 'bad_share'; end if;
    -- 친구는 선물로만 남의 스페이스에 내놓을 수 있음
    if not k.gift and p_share <> 'me' and not exists (select 1 from members m where m.family_id = k.family_id and m.user_id = auth.uid() and (m.role = 'parent' or coalesce(m.chon, 99) < 99)) then raise exception 'forbidden' using errcode = '42501'; end if;
    update sticker_packs set share = p_share where id = p_id;
  end if;
  return (select share from sticker_packs where id = p_id);
end $function$;
create or replace function private.sticker_gift_tell(p_id uuid) returns void language plpgsql security definer set search_path to 'public' as $function$
begin
  insert into notify_queue (tbl, record, run_after) select 'sticker_gift', jsonb_build_object('id', k.id, 'family_id', k.family_id, 'created_by', k.created_by, 'name', k.name, 'n', cardinality(k.paths)), now() from sticker_packs k where k.id = p_id;
  perform notify_kick_now();
exception when others then null;
end $function$;
-- 새 묶음 저장: space 그 집에 추가(내 것) · gift 그 집에 선물 · me 나만 쓰기
create or replace function public.sticker_pack_make(p_family uuid, p_name text, p_paths text[], p_mode text) returns uuid language plpgsql security definer set search_path to 'public' as $function$
declare rid uuid; p text; m members%rowtype; fid uuid := p_family; uid uuid := auth.uid();
begin
  select * into m from members where user_id = uid and family_id = p_family limit 1;
  if m.user_id is null or p_mode is null or p_mode not in ('space', 'gift', 'me') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_mode = 'space' and not (m.role = 'parent' or coalesce(m.chon, 99) < 99) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_mode = 'gift' and m.role = 'parent' then raise exception 'forbidden' using errcode = '42501'; end if;
  if coalesce(cardinality(p_paths), 0) = 0 then raise exception '스티커를 하나 이상 넣어주세요'; end if;
  if cardinality(p_paths) > 60 then raise exception '한 묶음에 60개까지 넣을 수 있어요'; end if;
  foreach p in array p_paths loop if p is null or p not like uid::text || '/stickers/%' then raise exception 'bad_path'; end if; end loop;
  if p_mode = 'me' then
    fid := coalesce(sticker_home(uid), p_family);
    if (select count(*) from sticker_packs k where k.created_by = uid and k.share = 'me' and not k.gift and not k.hidden) >= 30 then raise exception '나만 쓰는 묶음은 30개까지 만들 수 있어요'; end if;
  elsif (select count(*) from sticker_packs k where k.family_id = fid and not k.hidden and k.share <> 'me') >= 30 then raise exception '이 스페이스의 묶음이 30개로 꽉 찼어요. 나만 쓰기로 저장해 주세요'; end if;
  insert into sticker_packs(family_id, name, paths, created_by, share, gift, gift_at)
    values (fid, left(btrim(p_name), 20), p_paths, uid, case when p_mode = 'me' then 'me' else 'all' end, p_mode = 'gift', case when p_mode = 'gift' then now() end) returning sticker_packs.id into rid;
  if p_mode = 'gift' then perform private.sticker_gift_tell(rid); end if;
  return rid;
end $function$;
-- 이미 만든 내 묶음을 선물하기 (되돌릴 수 없음)
create or replace function public.sticker_pack_gift(p_id uuid, p_family uuid) returns boolean language plpgsql security definer set search_path to 'public' as $function$
declare k sticker_packs%rowtype;
begin
  select * into k from sticker_packs where id = p_id and not hidden and not gift and created_by = auth.uid() for update;
  if k.id is null or not exists (select 1 from members m where m.user_id = auth.uid() and m.family_id = p_family and m.role <> 'parent') then raise exception 'forbidden' using errcode = '42501'; end if;
  if (select count(*) from sticker_packs x where x.family_id = p_family and not x.hidden and x.share <> 'me' and x.id <> p_id) >= 30 then raise exception '이 스페이스의 묶음이 30개로 꽉 찼어요'; end if;
  update sticker_packs set family_id = p_family, gift = true, gift_at = now(), share = 'all', owner_hidden = false, space_hidden = false, space_hidden_by = null, space_hidden_at = null where id = p_id;
  perform private.sticker_gift_tell(p_id);
  return true;
end $function$;
-- 스페이스가 통째로 없어질 때: 선물이 아닌 묶음은 결제한 사람의 다른 스페이스로 옮겨 둠(나만 쓰기)
create or replace function private.sticker_packs_keep() returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  update sticker_packs k set family_id = h.f, share = 'me', space_hidden = false, space_hidden_by = null, space_hidden_at = null
    from (select p.created_by u, coalesce(sticker_home(p.created_by), (select m.family_id from members m where m.user_id = p.created_by and m.family_id <> old.id order by m.joined_at limit 1)) f
            from sticker_packs p where p.family_id = old.id and not p.hidden and not p.gift group by p.created_by) h
   where k.family_id = old.id and not k.hidden and not k.gift and k.created_by = h.u and h.f is not null and h.f <> old.id;
  return old;
exception when others then return old;
end $function$;
create or replace trigger sticker_packs_keep before delete on public.families for each row execute function private.sticker_packs_keep();
do $do$ declare s text; t text; f text; begin
  s := pg_get_functiondef('public.can_see_photo(text)'::regprocedure);
  t := replace(s, 'and not k.hidden and (not k.space_hidden or k.created_by = auth.uid() or m.role = ''parent'') and sticker_use_ok(k.share, k.created_by, k.family_id, m.role, m.chon)',
    'and not k.hidden and ((not k.space_hidden and not k.owner_hidden) or (m.role = ''parent'' and (k.gift or not k.owner_hidden))) and (k.gift or exists (select 1 from members o where o.family_id = k.family_id and o.user_id = k.created_by)) and sticker_use_ok(k.share, case when k.gift then null else k.created_by end, k.family_id, m.role, m.chon)');
  if t = s then raise exception 'can_see_photo: 바꿀 곳을 못 찾음'; end if; execute t;
  foreach f in array array['public.sticker_pack_save(uuid,text,text[])', 'public.sticker_pack_save_to(uuid,text,text[])'] loop
    s := pg_get_functiondef(f::regprocedure); t := replace(s, 'and not k.hidden) >= 30', 'and not k.hidden and k.share <> ''me'') >= 30');
    if t = s then raise exception '%: 바꿀 곳을 못 찾음', f; end if; execute t;
  end loop;
  -- 친구도 만들 수 있음(무료 대상이 아니면 결제)
  s := pg_get_functiondef('public.sticker_ai_status()'::regprocedure);
  t := replace(s, 'where m.user_id = auth.uid() and (m.role = ''parent'' or coalesce(m.chon, 99) < 99)) then return', 'where m.user_id = auth.uid()) then return');
  if t = s then raise exception 'status: 바꿀 곳을 못 찾음'; end if; execute t;
  select pg_get_functiondef(p.oid) into s from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'sticker_ai_begin';
  t := replace(s, ' or not exists (select 1 from members m where m.user_id = p_user and (m.role = ''parent'' or coalesce(m.chon, 99) < 99))', '');
  if t = s then raise exception 'begin: 바꿀 곳을 못 찾음'; end if; execute t;
end $do$;
revoke all on function public.sticker_pack_space_hide(uuid, boolean), public.sticker_space_hidden(), public.sticker_pack_info(uuid), public.sticker_pack_make(uuid, text, text[], text), public.sticker_pack_gift(uuid, uuid) from public, anon;
grant execute on function public.sticker_pack_space_hide(uuid, boolean), public.sticker_space_hidden(), public.sticker_pack_info(uuid), public.sticker_pack_make(uuid, text, text[], text), public.sticker_pack_gift(uuid, uuid) to authenticated;
revoke all on function private.sticker_packs_keep(), private.sticker_gift_tell(uuid) from public, anon, authenticated;
