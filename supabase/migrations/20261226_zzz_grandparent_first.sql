-- 할머니·할아버지·가족이 먼저 가입했을 때의 두 길
--  1) 초대 요청(join_asks): 아이 엄마·아빠의 전화번호로 "함께하고 싶어요"를 남김 → 엄마·아빠가 앱에서 수락하면 초대가 만들어지고, 요청한 사람은 자동으로 들어감
--  2) 먼저 만들어 두기(family_keepers): 조부모가 공간을 열어 맡아 두다가, 진짜 엄마·아빠가 들어오면 관리 권한이 넘어감(조부모는 가족으로)
-- 이 파일의 함수에는 지우는 문장을 넣지 않음. 지난 요청은 번호를 비우고 상태만 바꿈.

create or replace function private.kphone(p text) returns text language sql immutable as $$
  select case when left(d, 2) = '82' then '0' || ltrim(substr(d, 3), '0') else d end from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') d) x $$;
-- 지금 로그인한 사람의 (인증된) 전화번호. 예전 방식으로 로그인한 회원은 가입된 번호
create or replace function private.me_phone() returns text language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(
    (select nullif(private.kphone(u.phone), '') from auth.users u where u.id = auth.uid() and u.phone_confirmed_at is not null),
    (select m.phone from members m where m.user_id = auth.uid() limit 1)) $$;
create or replace function private.rel_label(p_rel text, p_label text) returns text language sql immutable as $$
  select case p_rel when 'gma' then '할머니' when 'gpa' then '할아버지' else coalesce(nullif(left(btrim(coalesce(p_label, '')), 10), ''), '가족') end $$;

create table if not exists public.join_asks (
  id uuid primary key default gen_random_uuid(),
  from_uid uuid not null references auth.users(id) on delete cascade,
  from_phone text not null,
  from_name text,
  rel text not null check (rel in ('gma', 'gpa', 'etc')),
  side text not null default 'B' check (side in ('P', 'M', 'B')),
  label text not null,
  to_phone text not null,          -- 끝난 요청은 '' 로 비움
  to_mask text not null,           -- 010-****-1234 (요청한 사람 화면용)
  status text not null default 'open' check (status in ('open', 'accepted', 'declined', 'cancelled', 'expired')),
  family_id uuid,
  created_at timestamptz not null default now(),
  answered_at timestamptz
);
alter table public.join_asks enable row level security;   -- 규칙 없음: 아래 함수로만 읽고 씀
create index if not exists join_asks_to on public.join_asks (to_phone) where status = 'open';
create index if not exists join_asks_from on public.join_asks (from_uid, created_at desc);

create table if not exists public.family_keepers (
  family_id uuid not null references public.families(id) on delete cascade,
  phone text not null,
  rel text not null check (rel in ('gma', 'gpa', 'etc')),
  side text not null default 'B' check (side in ('P', 'M', 'B')),
  label text not null,
  created_at timestamptz not null default now(),
  ended_at timestamptz,            -- 엄마·아빠가 들어와 넘겨준 때
  primary key (family_id, phone)
);
alter table public.family_keepers enable row level security;

-- 30일 지난 요청: 상대 번호·이름을 비우고, 열려 있던 것은 '만료'로
create or replace function private.asks_tidy() returns void language sql security definer set search_path = public, pg_temp as $$
  update join_asks set status = case when status = 'open' then 'expired' else status end, to_phone = '', from_name = null
   where to_phone <> '' and created_at < now() - interval '30 days' $$;

-- 요청 보내기 (요청하는 사람)
create or replace function public.ask_send(p_to text, p_rel text, p_side text, p_label text default null, p_name text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_me text; v_to text := private.kphone(p_to); v_label text := private.rel_label(p_rel, p_label);
  v_name text := nullif(left(btrim(coalesce(p_name, '')), 20), ''); v_id uuid; m record;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  v_me := private.me_phone();
  if v_me is null then raise exception 'phone_not_verified'; end if;
  if not exists (select 1 from user_consents where user_id = v_uid and terms_at is not null and privacy_at is not null) then raise exception 'need_consent'; end if;
  if p_rel is null or p_rel not in ('gma', 'gpa', 'etc') or coalesce(p_side, '') not in ('P', 'M', 'B') then raise exception 'bad_input'; end if;
  if v_to !~ '^01[0-9]{8,9}$' then return jsonb_build_object('ok', false, 'why', 'bad_phone'); end if;
  if v_to = v_me then return jsonb_build_object('ok', false, 'why', 'self'); end if;
  perform private.asks_tidy();
  -- 이미 그 사람의 공간에 초대돼 있으면 요청할 필요가 없음 → 바로 들어가면 됨
  if exists (select 1 from invites i join members p on p.family_id = i.family_id and p.phone = v_to and p.role = 'parent' where i.phone = v_me) then
    return jsonb_build_object('ok', true, 'invited', true); end if;
  if exists (select 1 from join_asks where from_uid = v_uid and to_phone = v_to and status = 'declined') then return jsonb_build_object('ok', false, 'why', 'declined'); end if;
  if (select count(*) from join_asks where from_uid = v_uid and created_at > now() - interval '1 day') >= 5 then return jsonb_build_object('ok', false, 'why', 'too_many'); end if;
  update join_asks set rel = p_rel, side = p_side, label = v_label, from_name = v_name, from_phone = v_me, created_at = now()
   where from_uid = v_uid and to_phone = v_to and status = 'open' returning id into v_id;
  if v_id is null then
    if (select count(*) from join_asks where from_uid = v_uid and status = 'open') >= 3 then return jsonb_build_object('ok', false, 'why', 'too_many_open'); end if;
    insert into join_asks (from_uid, from_phone, from_name, rel, side, label, to_phone, to_mask)
    values (v_uid, v_me, v_name, p_rel, p_side, v_label, v_to, left(v_to, 3) || '-****-' || right(v_to, 4)) returning id into v_id;
  end if;
  -- 그 번호가 이미 Gia의 엄마·아빠면 바로 알려줌
  for m in select distinct on (user_id) user_id, family_id from members where phone = v_to and role = 'parent' order by user_id, joined_at loop
    begin
      insert into notify_queue (tbl, record) values ('ai_push', jsonb_build_object('family_id', m.family_id, 'user_id', m.user_id,
        'title', '👋 가족이 초대를 기다려요', 'body', coalesce(v_name, '가족') || '님이 ' || v_label || '(으)로 함께하고 싶어 해요. 앱을 열어 확인해 주세요.'));
    exception when others then null; end;
  end loop;
  begin perform notify_kick_now(); exception when others then null; end;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- 내가 보낸 요청 (기다리는 화면)
create or replace function public.ask_mine() returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select (select jsonb_build_object('id', a.id, 'to', a.to_mask, 'rel', a.rel, 'side', a.side, 'label', a.label, 'status', a.status, 'at', a.created_at)
    from join_asks a where a.from_uid = auth.uid() and a.status in ('open', 'accepted', 'declined') and a.created_at > now() - interval '30 days'
    order by (a.status = 'open') desc, a.created_at desc limit 1) $$;

create or replace function public.ask_cancel(p_id uuid) returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  update join_asks set status = 'cancelled', to_phone = '', answered_at = now() where id = p_id and from_uid = auth.uid() and status = 'open';
  get diagnostics n = row_count; return n > 0;
end $$;

-- 엄마·아빠 쪽: 내 번호로 온 요청들 + 내가 이 공간을 '맡아 둔 사람'인지
create or replace function public.family_asks() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_fid uuid := my_family(); v_ph text := my_phone();
begin
  if auth.uid() is null or v_fid is null or v_ph is null then return jsonb_build_object('asks', '[]'::jsonb, 'keeper', false); end if;
  return jsonb_build_object(
    'keeper', exists (select 1 from family_keepers k where k.family_id = v_fid and k.phone = v_ph and k.ended_at is null),
    'asks', case when is_parent() then coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.from_name, 'p4', right(a.from_phone, 4), 'rel', a.rel, 'side', a.side, 'label', a.label, 'at', a.created_at) order by a.created_at)
        from join_asks a where a.to_phone = v_ph and a.status = 'open' and a.created_at > now() - interval '30 days'), '[]'::jsonb) else '[]'::jsonb end);
end $$;

-- 엄마·아빠가 답함: 수락하면 지금 보고 있는 공간에 초대가 만들어짐
create or replace function public.ask_answer(p_id uuid, p_ok boolean) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare a join_asks%rowtype; v_fid uuid := my_family(); v_ph text := my_phone();
begin
  if auth.uid() is null or v_fid is null or not is_parent() then raise exception 'not_allowed'; end if;
  select * into a from join_asks where id = p_id and status = 'open' and to_phone = v_ph for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if p_ok then
    insert into invites (family_id, phone, role, chon, side, label)
    values (v_fid, a.from_phone, 'family', case when a.rel = 'etc' then 2 else 1 end, a.side, a.label) on conflict (family_id, phone) do nothing;
    update join_asks set status = 'accepted', family_id = v_fid, answered_at = now(), to_phone = '' where id = p_id;
  else
    update join_asks set status = 'declined', answered_at = now() where id = p_id;
  end if;
  return jsonb_build_object('ok', true, 'label', a.label, 'name', a.from_name);
end $$;

-- 먼저 만들어 두기: 가족 만들기는 그대로 쓰고, 호칭만 바꾼 뒤 '맡아 둔 사람'으로 적어 둠
create or replace function public.create_family_keeper(p_baby_surname text, p_baby_first text, p_gender text, p_birth date, p_phone text, p_real_name text, p_rel text, p_side text, p_label text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare j jsonb; v_fid uuid; v_ph text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'); v_label text := private.rel_label(p_rel, p_label);
begin
  if p_rel is null or p_rel not in ('gma', 'gpa', 'etc') or coalesce(p_side, '') not in ('P', 'M', 'B') then raise exception 'bad_input'; end if;
  j := create_family(p_baby_surname => p_baby_surname, p_baby_first => p_baby_first, p_gender => p_gender, p_birth => p_birth, p_role => 'mom', p_phone => p_phone, p_real_name => p_real_name)::jsonb;
  v_fid := (j ->> 'family_id')::uuid;
  update invites set label = v_label where family_id = v_fid and phone = v_ph;
  update members set nickname = btrim(p_baby_first) || ' ' || v_label where family_id = v_fid and phone = v_ph;
  insert into family_keepers (family_id, phone, rel, side, label) values (v_fid, v_ph, p_rel, p_side, v_label);
  return j || jsonb_build_object('role', v_label, 'keeper', true);
end $$;

-- 진짜 엄마·아빠가 들어오면: 맡아 둔 사람은 가족(조부모 1촌, 그 외 2촌)으로, 고른 쪽(친가·외가)으로
create or replace function private.keeper_handover() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare k family_keepers%rowtype; v_chon int;
begin
  if new.role <> 'parent' or not exists (select 1 from family_keepers x where x.family_id = new.family_id and x.ended_at is null)
     or exists (select 1 from family_keepers x where x.family_id = new.family_id and x.phone = new.phone and x.ended_at is null) then return null; end if;
  for k in select * from family_keepers x where x.family_id = new.family_id and x.ended_at is null loop
    v_chon := case when k.rel = 'etc' then 2 else 1 end;
    update family_keepers set ended_at = now() where family_id = k.family_id and phone = k.phone;
    update invites set role = 'family', chon = v_chon, side = k.side, label = k.label where family_id = k.family_id and phone = k.phone;
    update members set role = 'family', chon = v_chon where family_id = k.family_id and phone = k.phone and role = 'parent';
    update members set side = k.side where family_id = k.family_id and phone = k.phone;
    begin
      insert into notifications (user_id, family_id, section, title, body, url, tag)
      select m.user_id, k.family_id, 'album', '🏡 이제 엄마·아빠가 이 공간을 맡아요', '아이 엄마·아빠가 들어와서 관리 권한이 넘어갔어요. 올린 사진과 기록은 그대로예요.', './#album', 'keeper-' || k.family_id
        from members m where m.family_id = k.family_id and m.phone = k.phone;
      insert into notify_queue (tbl, record)
      select 'ai_push', jsonb_build_object('family_id', k.family_id, 'user_id', m.user_id, 'title', '🏡 엄마·아빠가 들어왔어요', 'body', '이제 엄마·아빠가 이 공간을 맡아요. 올린 사진과 기록은 그대로예요.')
        from members m where m.family_id = k.family_id and m.phone = k.phone;
    exception when others then null; end;
  end loop;
  return null;
end $$;
create or replace trigger members_keeper_handover after insert or update of role on public.members for each row execute function private.keeper_handover();

revoke all on function public.ask_send(text, text, text, text, text), public.ask_mine(), public.ask_cancel(uuid), public.family_asks(), public.ask_answer(uuid, boolean),
  public.create_family_keeper(text, text, text, date, text, text, text, text, text) from public, anon;
grant execute on function public.ask_send(text, text, text, text, text), public.ask_mine(), public.ask_cancel(uuid), public.family_asks(), public.ask_answer(uuid, boolean),
  public.create_family_keeper(text, text, text, date, text, text, text, text, text) to authenticated;
revoke all on function private.me_phone(), private.asks_tidy(), private.keeper_handover() from public, anon, authenticated;

-- 하루에 한 번, 30일 지난 요청의 번호·이름을 비움 (요청을 보낼 때도 같이 함)
select cron.schedule('gia-asks-tidy', '23 19 * * *', 'select private.asks_tidy()');
