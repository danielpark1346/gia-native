-- 회원 탈퇴: 서버에 남는 전화번호를 지우고 다시 로그인하지 못하게 함. 같은 번호로 다시 가입하면 새 회원.
-- 계정 줄 자체를 없애면 그 사람이 남긴 대화·댓글이 같이 사라져서, 번호만 되돌릴 수 없는 별명(out…)으로 바꿈
create table if not exists private.forget_jobs (user_id uuid primary key, phone text, alias text not null, fams uuid[] not null default '{}', at timestamptz not null default now(), done_at timestamptz);
alter table private.forget_jobs enable row level security;
create or replace function private.account_forget(p_uid uuid, p_phone text) returns void language plpgsql security definer set search_path to 'public' as $function$
declare a text := 'out' || substr(md5(p_uid::text), 1, 12); f uuid[];
begin
  if p_phone is not null and char_length(p_phone) >= 10 then
    f := array(select distinct c.family_id from churn_log c where c.family_id is not null and (c.user_id = p_uid or c.phone = p_phone));
    update churn_log set phone = a, nickname = null where phone = p_phone or user_id = p_uid;
    update identity_log set phone = a where phone = p_phone;
    update sms_log set phone = null where phone = p_phone;
    update blocks set blocker_phone = a where blocker_phone = p_phone;
    update blocks set blocked_phone = a where blocked_phone = p_phone;
    update reports set reporter_phone = a where reporter_phone = p_phone;
    update reports set target_phone = a where target_phone = p_phone;
    update dev_state set phone = a where phone = p_phone;
    update chat_room_members set phone = a where phone = p_phone;
    update family_room_out set phone = a where phone = p_phone;
    update side_room_out set phone = a where phone = p_phone;
    -- 볼 사람을 직접 고른 글: 빼면 아무도 안 고른 글(모두 공개)이 될 수 있어 별명으로 바꿔 둠
    update posts set allow_phones = array_replace(allow_phones, p_phone, a) where family_id = any(f) and allow_phones @> array[p_phone];
    update baby_events set vis_phones = array_replace(vis_phones, p_phone, a), notify_phones = array_replace(notify_phones, p_phone, a)
      where family_id = any(f) and (vis_phones @> array[p_phone] or notify_phones @> array[p_phone]);
    -- 1:1 대화방 이름(dm:번호-번호)은 메시지가 많을 수 있어 1분 안에 뒤에서
    insert into private.forget_jobs (user_id, phone, alias, fams) values (p_uid, p_phone, a, f)
      on conflict (user_id) do update set phone = excluded.phone, fams = excluded.fams, at = now(), done_at = null;
  end if;
  update auth.users set phone = null, phone_confirmed_at = null, phone_change = '', banned_until = now() + interval '100 years', updated_at = now() where id = p_uid;
end $function$;
create or replace function private.forget_run() returns integer language plpgsql security definer set search_path to 'public' as $function$
declare j private.forget_jobs%rowtype; n int := 0; q text;
begin
  for j in select * from private.forget_jobs where done_at is null order by at limit 3 for update skip locked loop
    q := 'dm:%' || j.phone || '%';
    update chat_consents set room = replace(room, j.phone, j.alias), phone = case when phone = j.phone then j.alias else phone end, requested_by = case when requested_by = j.phone then j.alias else requested_by end
      where family_id = any(j.fams) and (room like q or phone = j.phone or requested_by = j.phone);
    update chat_reads set room = replace(room, j.phone, j.alias) where family_id = any(j.fams) and room like q;
    update chat_state set room = replace(room, j.phone, j.alias), phone = case when phone = j.phone then j.alias else phone end where family_id = any(j.fams) and (room like q or phone = j.phone);
    update message_tombstones set room = replace(room, j.phone, j.alias) where family_id = any(j.fams) and room like q;
    update messages set room = replace(room, j.phone, j.alias) where family_id = any(j.fams) and room like q;
    update private.forget_jobs set phone = null, done_at = now() where user_id = j.user_id;
    n := n + 1;
  end loop;
  return n;
end $function$;
revoke all on function private.account_forget(uuid, text), private.forget_run() from public, anon, authenticated;
do $do$ declare s text; t text; begin
  s := pg_get_functiondef('public.delete_account()'::regprocedure);
  t := replace(s, 'select phone into myphone from members where user_id = uid limit 1;', 'select phone into myphone from members where user_id = uid limit 1;
  if myphone is null then   -- 들어간 스페이스가 없는 회원
    select regexp_replace(coalesce(u.phone, ''''), ''\D'', '''', ''g'') into myphone from auth.users u where u.id = uid;
    if left(myphone, 2) = ''82'' then myphone := ''0'' || ltrim(substr(myphone, 3), ''0''); end if;
    myphone := nullif(myphone, '''');
  end if;');
  if t = s then raise exception 'delete_account 1: 바꿀 곳을 못 찾음'; end if;
  s := t; t := replace(s, '  return json_build_object(''ok'', true, ''deleted_families''', '  perform private.account_forget(uid, myphone);
  return json_build_object(''ok'', true, ''deleted_families''');
  if t = s then raise exception 'delete_account 2: 바꿀 곳을 못 찾음'; end if; execute t;
end $do$;
select cron.schedule('gia-forget', '* * * * *', 'select private.forget_run()');
