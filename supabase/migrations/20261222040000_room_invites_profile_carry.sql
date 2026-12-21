-- ① 다른 스페이스 단체방 초대: 아직 그 스페이스 구성원이 아닌 내가 받은 초대 목록 (대화 목록의 '메시지 요청' 칸용)
create or replace function public.my_room_invites()
returns table(family_id uuid, space_name text, room text, room_name text, by_name text, created_at timestamptz)
language sql stable security definer set search_path to 'public' as $$
  with me as (select phone from members where user_id = auth.uid() limit 1)
  select c.family_id, coalesce(nullif(f.baby_first, ''), f.baby_name), c.room,
         coalesce(nullif(trim(cr.name), ''), '단체 대화방'),
         (select m.nickname from members m where m.family_id = c.family_id and m.phone = c.requested_by limit 1), c.created_at
  from chat_consents c join me on me.phone = c.phone
  join chat_rooms cr on cr.id = c.room and cr.family_id = c.family_id
  join chat_room_members rm on rm.room = c.room and rm.phone = c.phone
  join families f on f.id = c.family_id
  where c.status <> 'declined'
    and exists (select 1 from invites i where i.family_id = c.family_id and i.phone = c.phone)
    and not exists (select 1 from members x where x.family_id = c.family_id and x.user_id = auth.uid());
$$;
-- ② 그 초대에 답하기: 허용 = 그 스페이스에 (초대된 관계 그대로) 들어가고 방에 입장 / 거절 = 표시만 바꿈 (보낸 사람에겐 티 안 남)
create or replace function public.room_invite_answer(p_family uuid, p_room text, p_ok boolean)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare v_phone text;
begin
  select phone into v_phone from members where user_id = auth.uid() limit 1;
  if v_phone is null then raise exception 'not_member'; end if;
  if not exists (select 1 from chat_consents c join chat_room_members rm on rm.room = c.room and rm.phone = c.phone
                 where c.family_id = p_family and c.room = p_room and c.phone = v_phone) then raise exception 'not_invited'; end if;
  if p_ok then
    perform accept_invite(p_family);
    update chat_consents set status = 'accepted', decided_at = now() where family_id = p_family and room = p_room and phone = v_phone;
  else
    update chat_consents set status = 'declined', decided_at = now() where family_id = p_family and room = p_room and phone = v_phone;
  end if;
  return true;
end $$;
revoke all on function public.my_room_invites() from public, anon;
revoke all on function public.room_invite_answer(uuid, text, boolean) from public, anon;
grant execute on function public.my_room_invites() to authenticated;
grant execute on function public.room_invite_answer(uuid, text, boolean) to authenticated;

-- ③ 다른 가족에 들어갈 때 내 프로필(사진·소개·실명, 별명이 비었으면 별명)을 그대로 가져감
create or replace function public.members_profile_carry()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare h members%rowtype;
begin
  select * into h from members where user_id = new.user_id and family_id <> new.family_id
   order by (role = 'parent') desc, (avatar_path is not null) desc, joined_at limit 1;
  if found then
    new.avatar_path := coalesce(new.avatar_path, h.avatar_path);
    new.bio := coalesce(new.bio, h.bio);
    new.real_name := coalesce(new.real_name, h.real_name);
    new.nickname := coalesce(nullif(trim(new.nickname), ''), h.nickname);
  end if;
  return new;
end $$;
create or replace trigger members_profile_carry before insert on public.members for each row execute function public.members_profile_carry();
