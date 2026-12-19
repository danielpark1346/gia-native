-- 1) 새 기기로 들어와도 프로필 사진·소개 이어받기 + 기존 데이터 보정
update public.members m set avatar_path = s.avatar_path, bio = coalesce(m.bio, s.bio)
from (select distinct on (phone) phone, avatar_path, bio from public.members where avatar_path is not null order by phone, joined_at desc) s
where m.phone = s.phone and m.avatar_path is null;

create or replace function public.join_family(p_phone text, p_password text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare
  v_uid uuid := auth.uid();
  v_phone text := regexp_replace(coalesce(p_phone,''), '\D', '', 'g');
  v_hash text; v_inv invites%rowtype; v_prev members%rowtype;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if (select count(*) from join_attempts where user_id = v_uid and at > now() - interval '10 minutes') >= 5 then
    raise exception 'too_many_attempts'; end if;
  select password_hash into v_hash from family_settings where id = 1;
  if v_hash is null or crypt(coalesce(p_password,''), v_hash) <> v_hash then
    insert into join_attempts(user_id) values (v_uid); raise exception 'wrong_password'; end if;
  select * into v_inv from invites where phone = v_phone;
  if not found then insert into join_attempts(user_id) values (v_uid); raise exception 'not_invited'; end if;
  select * into v_prev from members where phone = v_phone order by (avatar_path is not null) desc, joined_at desc limit 1;
  insert into members(user_id, phone, role, chon, nickname, avatar_path, bio)
  values (v_uid, v_phone, v_inv.role, v_inv.chon, v_prev.nickname, v_prev.avatar_path, v_prev.bio)
  on conflict (user_id) do update set phone = excluded.phone, role = excluded.role, chon = excluded.chon,
       nickname = coalesce(members.nickname, excluded.nickname), avatar_path = coalesce(members.avatar_path, excluded.avatar_path);
  return json_build_object('role', v_inv.role, 'chon', v_inv.chon, 'nickname', v_prev.nickname);
end $$;
revoke execute on function public.join_family(text, text) from public, anon;
grant execute on function public.join_family(text, text) to authenticated;

-- 2) 개인 DM: 메시지에 방(room) 추가. 'family' = 단톡, 'dm:번호-번호' = 1:1 (번호는 정렬)
create or replace function public.my_phone() returns text
language sql stable security definer set search_path = public as $$
  select phone from members where user_id = auth.uid();
$$;
revoke execute on function public.my_phone() from public, anon;
grant execute on function public.my_phone() to authenticated;

create or replace function public.in_room(p_room text) returns boolean
language sql stable security definer set search_path = public as $$
  select is_member() and (p_room = 'family'
    or (p_room like 'dm:%' and my_phone() = any(string_to_array(substr(p_room, 4), '-'))));
$$;
revoke execute on function public.in_room(text) from public, anon;
grant execute on function public.in_room(text) to authenticated;

alter table public.messages add column if not exists room text not null default 'family';
create index if not exists messages_room_idx on public.messages(room, id desc);

drop policy if exists msg_select on public.messages;
drop policy if exists msg_insert on public.messages;
create policy msg_select on public.messages for select using (in_room(room));
create policy msg_insert on public.messages for insert with check (in_room(room) and created_by = auth.uid());

-- 반응도 볼 수 있는 메시지에만
drop policy if exists react_select on public.message_reactions;
drop policy if exists react_insert on public.message_reactions;
create policy react_select on public.message_reactions for select
  using (exists (select 1 from messages m where m.id = message_id and in_room(m.room)));
create policy react_insert on public.message_reactions for insert
  with check (user_id = auth.uid() and exists (select 1 from messages m where m.id = message_id and in_room(m.room)));

-- 3) 읽음 표시를 방마다 따로
alter table public.chat_reads add column if not exists room text not null default 'family';
alter table public.chat_reads drop constraint if exists chat_reads_pkey;
alter table public.chat_reads add primary key (user_id, room);
drop policy if exists reads_select on public.chat_reads;
drop policy if exists reads_insert on public.chat_reads;
create policy reads_select on public.chat_reads for select using (in_room(room));
create policy reads_insert on public.chat_reads for insert with check (in_room(room) and user_id = auth.uid());
