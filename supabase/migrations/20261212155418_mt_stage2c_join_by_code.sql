create or replace function public.join_family(p_phone text, p_password text, p_code text default null)
returns json language plpgsql security definer set search_path to 'public','extensions' as $$
declare
  v_uid uuid := auth.uid();
  v_phone text := regexp_replace(coalesce(p_phone,''), '\D', '', 'g');
  v_code text := upper(trim(coalesce(p_code,'')));
  v_hash text; v_inv invites%rowtype; v_prev members%rowtype; v_side text;
  v_fid uuid;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if (select count(*) from join_attempts where user_id = v_uid and at > now() - interval '10 minutes') >= 5 then
    raise exception 'too_many_attempts'; end if;
  if v_code <> '' then
    select id into v_fid from families where invite_code = v_code;
    if v_fid is null then insert into join_attempts(user_id) values (v_uid); raise exception 'bad_code'; end if;
  else
    v_fid := '00000000-0000-0000-0000-000000000001';
  end if;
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
       family_id = excluded.family_id,
       nickname = coalesce(members.nickname, excluded.nickname), avatar_path = coalesce(members.avatar_path, excluded.avatar_path);
  return json_build_object('role', v_inv.role, 'chon', v_inv.chon, 'nickname', v_prev.nickname);
end $$;
