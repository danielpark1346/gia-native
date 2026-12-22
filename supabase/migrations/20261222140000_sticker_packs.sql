-- 가족 스티커 묶음: 가족이 직접 올린 스티커. 그 가족(친구 제외)만 고를 수 있고, 보낸 스티커는 대화방 사람 모두 봄
create table if not exists public.sticker_packs (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 20),
  paths text[] not null default '{}',
  created_by uuid not null default auth.uid(),
  hidden boolean not null default false,   -- 지우는 대신 숨김 (이미 보낸 스티커는 그대로 보여야 함)
  created_at timestamptz not null default now()
);
alter table public.sticker_packs enable row level security;   -- 정책 없음: 아래 함수로만 읽고 씀
revoke all on public.sticker_packs from anon, authenticated;
create index if not exists sticker_packs_fam on public.sticker_packs (family_id) where not hidden;
create index if not exists sticker_packs_paths on public.sticker_packs using gin (paths);

create or replace function public.sticker_can_edit(p_id uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from sticker_packs k join members m on m.family_id = k.family_id and m.user_id = auth.uid()
                 where k.id = p_id and not k.hidden and (m.role = 'parent' or (k.created_by = auth.uid() and coalesce(m.chon, 99) < 99)));
$$;

create or replace function public.my_sticker_packs() returns table(id uuid, family_id uuid, name text, paths text[], can_edit boolean)
language sql stable security definer set search_path to 'public' as $$
  select k.id, k.family_id, k.name, k.paths, bool_or(m.role = 'parent' or k.created_by = auth.uid())
    from sticker_packs k join members m on m.family_id = k.family_id and m.user_id = auth.uid()
   where not k.hidden and (m.role = 'parent' or coalesce(m.chon, 99) < 99)
   group by k.id order by (k.family_id = my_family()) desc nulls last, k.created_at;
$$;

-- p_id 없으면 새 묶음, 있으면 이름·스티커 고치기 (순서대로 전체를 받음)
create or replace function public.sticker_pack_save(p_id uuid, p_name text, p_paths text[]) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare fid uuid := my_family(); old text[] := '{}'; rid uuid; p text;
begin
  if p_id is not null then
    if not sticker_can_edit(p_id) then raise exception 'forbidden' using errcode = '42501'; end if;
    select k.paths into old from sticker_packs k where k.id = p_id for update;
  elsif not exists (select 1 from members m where m.user_id = auth.uid() and m.family_id = fid and (m.role = 'parent' or coalesce(m.chon, 99) < 99)) then
    raise exception 'forbidden' using errcode = '42501';
  elsif (select count(*) from sticker_packs k where k.family_id = fid and not k.hidden) >= 30 then
    raise exception '스티커 묶음은 30개까지 만들 수 있어요';
  end if;
  if coalesce(cardinality(p_paths), 0) = 0 then raise exception '스티커를 하나 이상 넣어주세요'; end if;
  if cardinality(p_paths) > 60 then raise exception '한 묶음에 60개까지 넣을 수 있어요'; end if;
  foreach p in array p_paths loop
    if p is null or not (p = any(old) or p like auth.uid()::text || '/stickers/%') then raise exception 'bad_path'; end if;
  end loop;
  if p_id is null then
    insert into sticker_packs(family_id, name, paths, created_by) values (fid, left(btrim(p_name), 20), p_paths, auth.uid()) returning sticker_packs.id into rid;
  else
    update sticker_packs k set name = left(btrim(p_name), 20), paths = p_paths where k.id = p_id returning k.id into rid;
  end if;
  return rid;
end $$;

create or replace function public.sticker_pack_hide(p_id uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if not sticker_can_edit(p_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  update sticker_packs set hidden = true where id = p_id;
end $$;

revoke all on function public.sticker_can_edit(uuid), public.my_sticker_packs(), public.sticker_pack_save(uuid, text, text[]), public.sticker_pack_hide(uuid) from public, anon;
grant execute on function public.sticker_can_edit(uuid), public.my_sticker_packs(), public.sticker_pack_save(uuid, text, text[]), public.sticker_pack_hide(uuid) to authenticated;

-- 묶음에 있는 파일은 '쓰는 중'으로 봄 (메시지를 지워도 스티커 파일이 안 지워지게)
create or replace function public.paths_in_use(p_paths text[]) returns text[]
language sql stable security definer set search_path to 'public' as $$
  select coalesce(array_agg(distinct p), '{}') from unnest(p_paths[1:500]) p
  where auth.uid() is not null and (
    exists (select 1 from post_photos where path = p or poster = p)
    or exists (select 1 from messages where media_path = p or media_poster = p)
    or exists (select 1 from stories where media_path = p or media_poster = p)
    or exists (select 1 from members where avatar_path = p)
    or exists (select 1 from sticker_packs k where k.paths @> array[p])
    or exists (select 1 from health_records h where h.files @> jsonb_build_array(jsonb_build_object('path', p))));
$$;
-- can_see_photo 에도 '내 가족 스티커 묶음에 있는 파일' 조건을 더함 (전체 정의는 서버의 migration sticker_packs)
