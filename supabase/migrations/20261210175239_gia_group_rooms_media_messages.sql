-- ===== 단체방 =====
create table if not exists public.chat_rooms (
  id text primary key,                       -- 'r:<uuid>'
  name text,
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.chat_room_members (
  room text not null references public.chat_rooms(id) on delete cascade,
  phone text not null,
  added_at timestamptz not null default now(),
  primary key (room, phone)
);
-- 각자 '대화 삭제'(내 화면에서 기록 지우기) 시점
create table if not exists public.chat_state (
  phone text not null, room text not null, cleared_at timestamptz,
  primary key (phone, room)
);

create or replace function public.in_room(p_room text) returns boolean
language sql stable security definer set search_path = public as $$
  select is_member() and (
    p_room = 'family'
    or (p_room like 'dm:%' and my_phone() = any(string_to_array(substr(p_room, 4), '-')))
    or (p_room like 'r:%' and exists (select 1 from chat_room_members where room = p_room and phone = my_phone())));
$$;

alter table public.chat_rooms enable row level security;
alter table public.chat_room_members enable row level security;
alter table public.chat_state enable row level security;
create policy rooms_select on public.chat_rooms for select using (in_room(id));
create policy roommem_select on public.chat_room_members for select using (in_room(room));
create policy state_select on public.chat_state for select using (phone = my_phone());
grant select on public.chat_rooms, public.chat_room_members, public.chat_state to authenticated;
grant all on public.chat_rooms, public.chat_room_members, public.chat_state to service_role;

-- 방 만들기 (나 + 고른 사람들)
create or replace function public.create_room(p_name text, p_phones text[]) returns text
language plpgsql security definer set search_path = public as $$
declare v_id text := 'r:' || gen_random_uuid(); v_me text := my_phone(); p text;
begin
  if v_me is null then raise exception 'not_member'; end if;
  insert into chat_rooms(id, name, created_by) values (v_id, nullif(trim(coalesce(p_name,'')),''), auth.uid());
  insert into chat_room_members(room, phone) values (v_id, v_me);
  foreach p in array coalesce(p_phones, '{}') loop
    if exists (select 1 from members where phone = p) then
      insert into chat_room_members(room, phone) values (v_id, p) on conflict do nothing; end if;
  end loop;
  return v_id;
end $$;
-- 사람 추가
create or replace function public.add_room_members(p_room text, p_phones text[]) returns void
language plpgsql security definer set search_path = public as $$
declare p text;
begin
  if p_room not like 'r:%' or not in_room(p_room) then raise exception 'forbidden'; end if;
  foreach p in array coalesce(p_phones, '{}') loop
    if exists (select 1 from members where phone = p) then
      insert into chat_room_members(room, phone) values (p_room, p) on conflict do nothing; end if;
  end loop;
end $$;
-- 방 이름 변경
create or replace function public.rename_room(p_room text, p_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_room not like 'r:%' or not in_room(p_room) then raise exception 'forbidden'; end if;
  update chat_rooms set name = nullif(trim(coalesce(p_name,'')),'') where id = p_room;
end $$;
-- 나가기 (단체방)
create or replace function public.leave_room(p_room text) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from chat_room_members where room = p_room and phone = my_phone();
  if not exists (select 1 from chat_room_members where room = p_room) then
    delete from messages where room = p_room; delete from chat_rooms where id = p_room; end if;
end $$;
-- 대화 삭제 (내 화면에서만 기록 지우기)
create or replace function public.clear_chat(p_room text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not in_room(p_room) then raise exception 'forbidden'; end if;
  insert into chat_state(phone, room, cleared_at) values (my_phone(), p_room, now())
  on conflict (phone, room) do update set cleared_at = now();
end $$;
do $$ declare f text; begin
  foreach f in array array['create_room(text,text[])','add_room_members(text,text[])','rename_room(text,text)','leave_room(text)','clear_chat(text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop; end $$;

-- ===== 사진·영상 메시지, 수정 =====
alter table public.messages add column if not exists kind text not null default 'text' check (kind in ('text','image','video'));
alter table public.messages add column if not exists media_path text;
alter table public.messages add column if not exists media_poster text;
alter table public.messages add column if not exists width int;
alter table public.messages add column if not exists height int;
alter table public.messages add column if not exists edited_at timestamptz;
alter table public.messages drop constraint if exists messages_body_check;
alter table public.messages add constraint messages_body_check check (char_length(body) <= 1000 and (kind <> 'text' or char_length(body) >= 1));
create index if not exists messages_media_idx on public.messages(media_path);

-- 내가(같은 번호의 다른 기기 포함) 보낸 메시지만 수정·삭제
create or replace function public.is_my_uid(p_uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where user_id = p_uid and phone = my_phone());
$$;
revoke execute on function public.is_my_uid(uuid) from public, anon;
grant execute on function public.is_my_uid(uuid) to authenticated;
drop policy if exists msg_delete on public.messages;
drop policy if exists msg_update on public.messages;
create policy msg_delete on public.messages for delete using (is_my_uid(created_by));
create policy msg_update on public.messages for update using (is_my_uid(created_by)) with check (is_my_uid(created_by));

-- 메시지 사진·영상은 그 방 사람만 볼 수 있게
create or replace function public.can_see_photo(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select is_parent() and p_path not like '%/chat/%'
    or (is_member() and split_part(p_path, '/', 1) = auth.uid()::text)
    or (is_member() and exists (select 1 from members where avatar_path = p_path))
    or exists (select 1 from messages m where (m.media_path = p_path or m.media_poster = p_path) and in_room(m.room))
    or exists (select 1 from post_photos ph join posts p on p.id = ph.post_id
               where (ph.path = p_path or ph.poster = p_path)
                 and (is_parent() or p.created_by = auth.uid() or p.max_chon >= coalesce(my_chon(), 1000)));
$$;

alter publication supabase_realtime add table public.chat_rooms, public.chat_room_members;
