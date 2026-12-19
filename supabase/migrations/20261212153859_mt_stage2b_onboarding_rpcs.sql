-- PK 가족단위로
alter table public.family_room_out drop constraint family_room_out_pkey;
alter table public.family_room_out add primary key (family_id, phone);
alter table public.chat_state drop constraint chat_state_pkey;
alter table public.chat_state add primary key (family_id, phone, room);

-- 번호 인증 코드 발급 (테스트: 코드 반환 + 마스터 000000 허용)
create or replace function public.request_phone_code(p_phone text)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_phone text := regexp_replace(coalesce(p_phone,''),'\D','','g'); v_code text;
begin
  if char_length(v_phone) < 10 then raise exception 'bad_phone'; end if;
  v_code := lpad((floor(random()*1000000))::int::text, 6, '0');
  insert into phone_verifications(phone, code, verified, verified_at, expires_at, attempts, created_at)
  values (v_phone, v_code, false, null, now()+interval '5 minutes', 0, now())
  on conflict (phone) do update set code=excluded.code, verified=false, verified_at=null, expires_at=excluded.expires_at, attempts=0, created_at=now();
  return json_build_object('sent', true, 'dev_code', v_code, 'test_master', '000000');
end $$;

create or replace function public.verify_phone_code(p_phone text, p_code text)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_phone text := regexp_replace(coalesce(p_phone,''),'\D','','g'); v_row phone_verifications%rowtype;
begin
  if coalesce(p_code,'') = '000000' then
    insert into phone_verifications(phone, code, verified, verified_at, expires_at)
    values (v_phone,'000000',true,now(),now()+interval '30 minutes')
    on conflict (phone) do update set verified=true, verified_at=now();
    return json_build_object('verified', true);
  end if;
  select * into v_row from phone_verifications where phone=v_phone;
  if not found or v_row.expires_at < now() then raise exception 'code_expired'; end if;
  if v_row.attempts >= 5 then raise exception 'too_many_attempts'; end if;
  if v_row.code <> coalesce(p_code,'') then
    update phone_verifications set attempts = attempts+1 where phone=v_phone;
    raise exception 'wrong_code';
  end if;
  update phone_verifications set verified=true, verified_at=now() where phone=v_phone;
  return json_build_object('verified', true);
end $$;

-- 가족 생성 (가입): 아기 성/이름, 성별, 생일, 본인 엄마/아빠, 인증된 번호
create or replace function public.create_family(
  p_baby_surname text, p_baby_first text, p_gender text, p_birth date,
  p_role text, p_phone text, p_password text default null)
returns json language plpgsql security definer set search_path to 'public','extensions' as $$
declare
  v_uid uuid := auth.uid();
  v_phone text := regexp_replace(coalesce(p_phone,''),'\D','','g');
  v_first text := trim(coalesce(p_baby_first,''));
  v_sur text := nullif(trim(coalesce(p_baby_surname,'')),'');
  v_relation text := case when p_role in ('dad','father','아빠','P') then '아빠' else '엄마' end;
  v_fid uuid; v_code text;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if v_first = '' then raise exception 'need_name'; end if;
  if p_gender is not null and p_gender not in ('M','F') then raise exception 'bad_gender'; end if;
  if char_length(v_phone) < 10 then raise exception 'bad_phone'; end if;
  if not exists (select 1 from phone_verifications where phone=v_phone and verified and verified_at > now() - interval '30 minutes') then
    raise exception 'phone_not_verified'; end if;
  if exists (select 1 from members where user_id = v_uid) then raise exception 'already_member'; end if;

  insert into families(name, baby_name, baby_surname, baby_first, baby_gender, baby_birth, feed_interval_min, invite_code, password_hash, created_by)
  values (v_first||'네', coalesce(v_sur,'')||v_first, v_sur, v_first, p_gender, p_birth, 180,
          upper(substr(md5(random()::text),1,6)),
          case when p_password is not null and char_length(p_password)>=4 then crypt(p_password, gen_salt('bf')) else null end,
          v_uid)
  returning id, invite_code into v_fid, v_code;

  insert into invites(family_id, phone, role, chon, side, label) values (v_fid, v_phone, 'parent', 0, 'B', v_relation);
  insert into members(user_id, phone, role, chon, side, nickname, family_id)
  values (v_uid, v_phone, 'parent', 0, 'B', v_first||' '||v_relation, v_fid);

  return json_build_object('family_id', v_fid, 'baby_first', v_first, 'role', v_relation, 'invite_code', v_code);
end $$;

-- 초대코드로 가족 미리보기
create or replace function public.family_by_code(p_code text)
returns json language sql stable security definer set search_path to 'public' as $$
  select json_build_object('family_id', id, 'baby_first', baby_first, 'baby_name', baby_name, 'baby_gender', baby_gender)
  from families where invite_code = upper(trim(coalesce(p_code,'')));
$$;

-- 내 가족 정보 (families 기준)
create or replace function public.get_family()
returns json language sql stable security definer set search_path to 'public' as $$
  select case when is_member() then json_build_object(
    'baby_name', baby_name, 'baby_first', baby_first, 'baby_surname', baby_surname,
    'baby_gender', baby_gender, 'baby_birth', baby_birth,
    'feed_interval_min', feed_interval_min, 'emoji_set', emoji_set, 'invite_code', invite_code)
  end from families where id = my_family();
$$;

-- 가족 정보 수정 (성별·이름·이모지 포함)
create or replace function public.update_family(p_baby_name text, p_baby_birth date, p_feed_interval_min integer,
  p_baby_surname text default null, p_baby_first text default null, p_baby_gender text default null, p_emoji_set jsonb default null)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not is_parent() then raise exception 'forbidden'; end if;
  if p_baby_gender is not null and p_baby_gender not in ('M','F') then raise exception 'bad_gender'; end if;
  update families set
    baby_surname = case when p_baby_surname is null then baby_surname else nullif(trim(p_baby_surname),'') end,
    baby_first   = coalesce(nullif(trim(p_baby_first),''), baby_first),
    baby_gender  = coalesce(p_baby_gender, baby_gender),
    baby_birth   = p_baby_birth,
    feed_interval_min = greatest(30, least(600, coalesce(p_feed_interval_min, feed_interval_min))),
    emoji_set    = coalesce(p_emoji_set, emoji_set)
  where id = my_family();
  update families set baby_name =
    case when p_baby_first is not null or p_baby_surname is not null
         then coalesce(baby_surname,'')||coalesce(baby_first,'')
         else coalesce(nullif(trim(p_baby_name),''), baby_name) end
  where id = my_family();
end $$;

create or replace function public.set_family_password(p_password text)
returns void language plpgsql security definer set search_path to 'public','extensions' as $$
begin
  if not is_parent() then raise exception 'forbidden'; end if;
  if char_length(coalesce(p_password,'')) < 4 then raise exception 'too_short'; end if;
  update families set password_hash = crypt(p_password, gen_salt('bf')) where id = my_family();
end $$;

-- 기존 비번 가입: families 기준 + 대상 가족 지정(테스트=지아)
create or replace function public.join_family(p_phone text, p_password text)
returns json language plpgsql security definer set search_path to 'public','extensions' as $$
declare
  v_uid uuid := auth.uid();
  v_phone text := regexp_replace(coalesce(p_phone,''), '\D', '', 'g');
  v_hash text; v_inv invites%rowtype; v_prev members%rowtype; v_side text;
  v_fid uuid := '00000000-0000-0000-0000-000000000001';
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if (select count(*) from join_attempts where user_id = v_uid and at > now() - interval '10 minutes') >= 5 then
    raise exception 'too_many_attempts'; end if;
  select password_hash into v_hash from families where id = v_fid;
  if v_hash is null or crypt(coalesce(p_password,''), v_hash) <> v_hash then
    insert into join_attempts(user_id) values (v_uid); raise exception 'wrong_password'; end if;
  select * into v_inv from invites where phone = v_phone and family_id = v_fid;
  if not found then insert into join_attempts(user_id) values (v_uid); raise exception 'not_invited'; end if;
  select * into v_prev from members where phone = v_phone and family_id = v_fid order by (avatar_path is not null) desc, joined_at desc limit 1;
  v_side := case when v_inv.role = 'parent' then 'B' else coalesce(v_inv.side, 'B') end;
  insert into members(user_id, phone, role, chon, side, nickname, avatar_path, bio, family_id)
  values (v_uid, v_phone, v_inv.role, v_inv.chon, v_side, v_prev.nickname, v_prev.avatar_path, v_prev.bio, v_fid)
  on conflict (user_id) do update set phone = excluded.phone, role = excluded.role, chon = excluded.chon, side = excluded.side,
       nickname = coalesce(members.nickname, excluded.nickname), avatar_path = coalesce(members.avatar_path, excluded.avatar_path);
  return json_build_object('role', v_inv.role, 'chon', v_inv.chon, 'nickname', v_prev.nickname);
end $$;

-- 가족단위로 스코프 보정
create or replace function public.in_room(p_room text)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select is_member() and (
    (p_room = 'family' and not exists (select 1 from family_room_out where phone = my_phone() and family_id = my_family()))
    or (p_room = 'paternal' and (is_parent() or my_side() in ('P','B')))
    or (p_room = 'maternal' and (is_parent() or my_side() in ('M','B')))
    or (p_room like 'dm:%' and my_phone() = any(string_to_array(substr(p_room, 4), '-')))
    or (p_room like 'r:%' and exists (select 1 from chat_room_members where room = p_room and phone = my_phone())));
$$;

create or replace function public.set_member_scope(p_phone text, p_chon integer, p_side text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_role text; v_side text;
begin
  if not is_parent() then raise exception 'not_allowed'; end if;
  v_role := case when p_chon = 0 then 'parent' else 'family' end;
  v_side := case when p_chon = 0 then 'B' else coalesce(nullif(p_side,''),'B') end;
  update invites set chon = p_chon, side = v_side, role = v_role where phone = p_phone and family_id = my_family();
  update members set chon = p_chon, side = v_side, role = v_role where phone = p_phone and family_id = my_family();
end $$;

create or replace function public.family_room_add(p_phones text[])
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not is_parent() then raise exception '가족 대화방 관리는 엄마·아빠만 할 수 있어요'; end if;
  delete from family_room_out where phone = any(coalesce(p_phones, '{}')) and family_id = my_family();
end $$;

create or replace function public.family_room_leave()
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not is_member() then raise exception 'forbidden'; end if;
  if is_parent() then raise exception '엄마·아빠는 가족 대화방을 나갈 수 없어요'; end if;
  insert into family_room_out(family_id, phone, by_self) values (my_family(), my_phone(), true)
  on conflict (family_id, phone) do update set by_self = true, removed_at = now();
end $$;

create or replace function public.family_room_rejoin()
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not exists (select 1 from family_room_out where phone = my_phone() and family_id = my_family() and (by_self or is_parent())) then
    raise exception '엄마·아빠가 내보낸 방이라 다시 초대받아야 해요'; end if;
  delete from family_room_out where phone = my_phone() and family_id = my_family();
end $$;

create or replace function public.family_room_remove(p_phone text)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not is_parent() then raise exception '가족 대화방 관리는 엄마·아빠만 할 수 있어요'; end if;
  if exists (select 1 from members where phone = p_phone and role = 'parent' and family_id = my_family()) then raise exception '엄마·아빠는 내보낼 수 없어요'; end if;
  insert into family_room_out(family_id, phone, by_self) values (my_family(), p_phone, false)
  on conflict (family_id, phone) do update set by_self = false, removed_at = now();
end $$;

create or replace function public.clear_chat(p_room text)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not in_room(p_room) then raise exception 'forbidden'; end if;
  insert into chat_state(family_id, phone, room, cleared_at) values (my_family(), my_phone(), p_room, now())
  on conflict (family_id, phone, room) do update set cleared_at = now();
end $$;

create or replace function public.create_room(p_name text, p_phones text[])
returns text language plpgsql security definer set search_path to 'public' as $$
declare v_id text := 'r:' || gen_random_uuid(); v_me text := my_phone(); p text;
begin
  if v_me is null then raise exception 'not_member'; end if;
  insert into chat_rooms(id, name, created_by) values (v_id, nullif(trim(coalesce(p_name,'')),''), auth.uid());
  insert into chat_room_members(room, phone) values (v_id, v_me);
  foreach p in array coalesce(p_phones, '{}') loop
    if exists (select 1 from members where phone = p and family_id = my_family()) then
      insert into chat_room_members(room, phone) values (v_id, p) on conflict do nothing; end if;
  end loop;
  return v_id;
end $$;

create or replace function public.add_room_members(p_room text, p_phones text[])
returns void language plpgsql security definer set search_path to 'public' as $$
declare p text;
begin
  if p_room not like 'r:%' or not in_room(p_room) then raise exception 'forbidden'; end if;
  foreach p in array coalesce(p_phones, '{}') loop
    if exists (select 1 from members where phone = p and family_id = my_family()) then
      insert into chat_room_members(room, phone) values (p_room, p) on conflict do nothing; end if;
  end loop;
end $$;

create or replace function public.sync_member_from_invite()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  update members set chon = new.chon, role = new.role where phone = new.phone and family_id = new.family_id;
  return new;
end $$;
