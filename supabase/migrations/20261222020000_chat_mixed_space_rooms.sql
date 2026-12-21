-- 스페이스를 섞는 단체방 (2026-12-22): 엄마·아빠가 '내가 속한 다른 스페이스 사람'을 방에 넣으면, 그 사람은 이 스페이스에 '친구'로 초대됨.
-- 초대를 수락하면 스페이스에 들어오면서 그 방에도 바로 들어옴 (방은 이 스페이스의 보통 단체방 그대로).
CREATE OR REPLACE FUNCTION public.accept_invite(p_family_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_uid uuid := auth.uid(); v_phone text; v_inv invites%rowtype; v_prev members%rowtype; v_side text; v_nick text;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select phone into v_phone from members where user_id=v_uid limit 1;
  if v_phone is null then raise exception 'not_member'; end if;
  select * into v_inv from invites where phone=v_phone and family_id=p_family_id;
  if not found then raise exception 'not_invited'; end if;
  if exists (select 1 from members where user_id=v_uid and family_id=p_family_id) then
    return json_build_object('ok',true,'family_id',p_family_id,'need_nick',false); end if;
  select * into v_prev from members where phone=v_phone and family_id=p_family_id order by (avatar_path is not null) desc, joined_at desc limit 1;
  v_side := case when v_inv.role='parent' then 'B' else coalesce(v_inv.side,'B') end;
  v_nick := coalesce(v_prev.nickname, nullif(trim(coalesce(v_inv.label,'')),''));
  insert into members(user_id,phone,role,chon,side,nickname,avatar_path,bio,family_id)
  values (v_uid,v_phone,v_inv.role,v_inv.chon,v_side,v_nick,v_prev.avatar_path,v_prev.bio,p_family_id)
  on conflict (user_id,family_id) do nothing;
  return json_build_object('ok',true,'family_id',p_family_id,'need_nick',(v_nick is null));
end $function$
;

CREATE OR REPLACE FUNCTION public.add_room_members(p_room text, p_phones text[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p text; v_me text := my_phone(); v_fam uuid := my_family(); v_ok boolean;
begin
  if p_room not like 'r:%' or not in_room(p_room) or chat_status(p_room) <> 'accepted' then raise exception 'forbidden'; end if;
  foreach p in array coalesce(p_phones, '{}') loop
    if exists (select 1 from members where phone = p and family_id = v_fam) then
      insert into chat_room_members(room, phone) values (p_room, p) on conflict do nothing;
      v_ok := chat_both_parents(v_fam, v_me, p);
      insert into chat_consents (family_id, room, phone, status, requested_by, notified, decided_at)
        values (v_fam, p_room, p, case when v_ok then 'accepted' else 'pending' end, v_me, v_ok, case when v_ok then now() end) on conflict do nothing;
    else
      perform chat_add_outsider(v_fam, v_me, p, p_room);
    end if;
  end loop;
end $function$
;

CREATE OR REPLACE FUNCTION public.chat_add_outsider(p_family uuid, p_me text, p_phone text, p_room text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_nick text; v_side text;
begin
  if not exists (select 1 from members where family_id = p_family and phone = p_me and role = 'parent' and user_id = auth.uid()) then return false; end if;
  select o.nickname into v_nick
    from members o join members me on me.family_id = o.family_id and me.user_id = auth.uid()
   where o.phone = p_phone and o.family_id <> p_family order by o.joined_at limit 1;
  if not found then return false; end if;
  select case parent_kind when 'mom' then 'M' when 'dad' then 'P' else 'B' end into v_side
    from members where family_id = p_family and phone = p_me and role = 'parent' limit 1;
  insert into invites (family_id, phone, role, chon, side, label)
    values (p_family, p_phone, 'family', 99, coalesce(v_side, 'B'), v_nick) on conflict (family_id, phone) do nothing;
  insert into chat_room_members (room, phone) values (p_room, p_phone) on conflict do nothing;
  insert into chat_consents (family_id, room, phone, status, requested_by, notified, decided_at)
    values (p_family, p_room, p_phone, 'accepted', p_me, true, now()) on conflict do nothing;   -- 스페이스 초대를 수락하는 것이 곧 허용
  return true;
end $function$
;

CREATE OR REPLACE FUNCTION public.create_room(p_name text, p_phones text[])
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_id text := 'r:' || gen_random_uuid(); v_me text := my_phone(); v_fam uuid := my_family(); p text; v_ok boolean;
begin
  if v_me is null then raise exception 'not_member'; end if;
  insert into chat_rooms(id, name, created_by) values (v_id, nullif(trim(coalesce(p_name,'')),''), auth.uid());
  insert into chat_room_members(room, phone) values (v_id, v_me);
  insert into chat_consents (family_id, room, phone, status, notified, decided_at) values (v_fam, v_id, v_me, 'accepted', true, now()) on conflict do nothing;
  foreach p in array coalesce(p_phones, '{}') loop
    if p = v_me then continue; end if;
    if exists (select 1 from members where phone = p and family_id = v_fam) then
      insert into chat_room_members(room, phone) values (v_id, p) on conflict do nothing;
      v_ok := chat_both_parents(v_fam, v_me, p);
      insert into chat_consents (family_id, room, phone, status, requested_by, notified, decided_at)
        values (v_fam, v_id, p, case when v_ok then 'accepted' else 'pending' end, v_me, v_ok, case when v_ok then now() end) on conflict do nothing;
    else
      perform chat_add_outsider(v_fam, v_me, p, v_id);
    end if;
  end loop;
  return v_id;
end $function$
;

CREATE OR REPLACE FUNCTION public.my_space_people()
 RETURNS TABLE(family_id uuid, space_name text, phone text, nickname text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select distinct on (o.phone) o.family_id, coalesce(nullif(f.baby_first, ''), f.baby_name), o.phone, o.nickname
  from members me join members o on o.family_id = me.family_id join families f on f.id = o.family_id
  where me.user_id = auth.uid() and o.family_id <> my_family() and o.phone <> me.phone
    and not exists (select 1 from members x where x.family_id = my_family() and x.phone = o.phone)
  order by o.phone, o.joined_at;
$function$
;

revoke all on function public.my_space_people() from public, anon;
grant execute on function public.my_space_people() to authenticated;
revoke all on function public.chat_add_outsider(uuid, text, text, text) from public, anon, authenticated;
