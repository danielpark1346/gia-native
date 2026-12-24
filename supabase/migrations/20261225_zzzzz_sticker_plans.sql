-- 이모티콘을 셋으로 나눔: 나만 쓰기(3,000원) · 스페이스와 같이 쓰기(5,000원, 범위 고르기) · 선물(한 사람 3,000원 / 스페이스 5,000원) + 나만 → 같이 바꾸기(2,000원)
-- plan: me = 한 사람만 쓰는 묶음, space = 스페이스와 같이 쓸 수 있는 묶음. 지금까지 만든 묶음은 모두 space 그대로
alter table public.sticker_ai_config add column if not exists product_me text not null default 'sticker_me_28', add column if not exists krw_me integer not null default 3000,
  add column if not exists product_up text not null default 'sticker_share_up', add column if not exists krw_up integer not null default 2000;
update public.sticker_ai_config set price_krw = 5000, updated_at = now() where id = 1;
alter table public.sticker_ai_jobs add column if not exists plan text not null default 'space' constraint sticker_ai_jobs_plan_ok check (plan in ('me', 'space'));
alter table public.sticker_packs add column if not exists plan text not null default 'space' constraint sticker_packs_plan_ok check (plan in ('me', 'space')),
  add column if not exists given_by uuid, add column if not exists up_at timestamptz;
alter table public.sticker_orders add column if not exists krw integer, add column if not exists pack_id uuid;

create or replace function private.sticker_kind(p_product text) returns text language sql stable security definer set search_path to 'public' as $function$
  select case when p_product = c.product_me then 'me' when p_product = c.product_up then 'up' else 'space' end from sticker_ai_config c where c.id = 1;
$function$;
create or replace function private.sticker_paid(p_user uuid, p_kind text) returns integer language sql stable security definer set search_path to 'public' as $function$
  select count(*)::int from sticker_orders o where o.user_id = p_user and o.status = 'paid' and private.sticker_kind(o.product_id) = p_kind;
$function$;

create or replace function public.sticker_ai_status() returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare c sticker_ai_config%rowtype; fid uuid := my_family(); j sticker_ai_jobs%rowtype; free boolean; cr int; cm int; cu int; gf int := 0; d date := (now() at time zone 'Asia/Seoul')::date;
begin
  select * into c from sticker_ai_config where id = 1;
  if auth.uid() is null or fid is null or not found or not c.enabled then return jsonb_build_object('ok', false, 'why', 'off'); end if;
  if not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('ok', false, 'why', 'member'); end if;
  perform sticker_credit_fix(auth.uid());
  free := sticker_free_home(auth.uid()) is not null;
  cr := private.sticker_paid(auth.uid(), 'space'); cm := private.sticker_paid(auth.uid(), 'me'); cu := private.sticker_paid(auth.uid(), 'up');
  if not free then
    perform sticker_gift_grant(m.family_id) from members m where m.user_id = auth.uid() and m.role = 'parent';
    select count(*) into gf from sticker_gifts g join members m on m.family_id = g.family_id where m.user_id = auth.uid() and m.role = 'parent' and g.status = 'open'; cr := cr + gf; end if;
  select * into j from sticker_ai_jobs where user_id = auth.uid() and family_id = fid and status = 'running' and (base_path is not null or cardinality(cand_paths) > 0 or exists (select 1 from sticker_ai_keep k where k.job_id = sticker_ai_jobs.id and k.kind = 'cand' and k.image is not null)) and created_at > now() - interval '7 days' order by created_at desc limit 1;
  if not free and cr = 0 and cm = 0 and j.id is null and not c.pay_android and not c.pay_ios then return jsonb_build_object('ok', false, 'why', 'paid'); end if;
  return jsonb_build_object('ok', true, 'allow_child', c.allow_child, 'free', free, 'credits', cr, 'cr', jsonb_build_object('me', cm, 'space', cr, 'up', cu), 'gift', gf,
    'pay', case when free then null else jsonb_build_object('android', c.pay_android, 'ios', c.pay_ios, 'product', c.product_id, 'krw', c.price_krw,
      'me', jsonb_build_object('product', c.product_me, 'krw', c.krw_me), 'up', jsonb_build_object('product', c.product_up, 'krw', c.krw_up)) end,
    'full', (select coalesce(sum(n_images), 0) from sticker_ai_jobs where day = d) >= c.global_daily_images - 29,
    'left', case when free then greatest(c.family_daily - sticker_free_used(auth.uid(), sticker_free_home(auth.uid())), 0) else 9 end, 'regen', case when free then c.regen_per_job else c.paid_regen end,
    'job', case when j.id is null then null else jsonb_build_object('id', j.id, 'plan', j.plan, 'style', j.style, 'subject', j.subject, 'who', j.who, 'base_path', j.base_path, 'n_regen', j.n_regen, 'n_cand', j.n_cand, 'cand_paths', to_jsonb(j.cand_paths),
      'items', (select coalesce(jsonb_agg(jsonb_build_object('i', t.i, 'text', t.text, 'src', t.src, 'st', t.st, 'path', t.path) order by t.i), '[]'::jsonb) from sticker_ai_items t where t.job_id = j.id)) end);
end $function$;

-- 시작: 고른 쓰임(plan)에 맞는 이용권을 하나 씀. 나만 쓰기는 3,000원권 → 가입 선물 → 5,000원권 차례, 같이 쓰기는 가입 선물 → 5,000원권
create or replace function public.sticker_ai_begin(p_user uuid, p_family uuid, p jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare c sticker_ai_config%rowtype; d date := (now() at time zone 'Asia/Seoul')::date; jid uuid; x jsonb; n int := 0; free boolean; oid uuid; gid uuid; home uuid; want text := case when p->>'plan' = 'me' then 'me' else 'space' end; pl text := 'space';
begin
  select * into c from sticker_ai_config where id = 1;
  if not found or not c.enabled then return jsonb_build_object('ok', false, 'why', 'off'); end if;
  if p_user is null or p_family is null or not exists (select 1 from members m where m.user_id = p_user and m.family_id = p_family) then return jsonb_build_object('ok', false, 'why', 'member'); end if;
  if coalesce(p->>'subject', '') not in ('adult', 'child') or coalesce(p->>'style', '') not in ('cute', 'real', 'hand', '3d') then return jsonb_build_object('ok', false, 'why', 'bad'); end if;
  if p->>'subject' = 'child' and not c.allow_child then return jsonb_build_object('ok', false, 'why', 'child'); end if;
  if p->>'subject' = 'child' and p->>'style' = 'real' then return jsonb_build_object('ok', false, 'why', 'child_real'); end if;
  if jsonb_typeof(p->'items') <> 'array' or jsonb_array_length(p->'items') < 1 or jsonb_array_length(p->'items') > 28 then return jsonb_build_object('ok', false, 'why', 'bad'); end if;
  perform pg_advisory_xact_lock(hashtext('sticker_ai:' || p_family::text));
  perform sticker_credit_fix(p_user);
  home := sticker_free_home(p_user); free := home is not null;
  if free and sticker_free_used(p_user, home) >= c.family_daily then return jsonb_build_object('ok', false, 'why', 'daily'); end if;
  if (select count(*) from sticker_ai_jobs where user_id = p_user and day = d) >= 16 then return jsonb_build_object('ok', false, 'why', 'daily'); end if;
  if (select coalesce(sum(n_images), 0) from sticker_ai_jobs where day = d) >= c.global_daily_images then return jsonb_build_object('ok', false, 'why', 'busy'); end if;
  if not free then
    if want = 'me' then
      select o.id into oid from sticker_orders o where o.user_id = p_user and o.status = 'paid' and private.sticker_kind(o.product_id) = 'me' order by o.created_at limit 1 for update skip locked;
      if oid is not null then pl := 'me'; end if;
    end if;
    if oid is null then
      perform sticker_gift_grant(m.family_id) from members m where m.user_id = p_user and m.role = 'parent';
      update sticker_gifts set status = 'used', used_at = now(), used_by = p_user where id = (select g.id from sticker_gifts g join members m on m.family_id = g.family_id
        where m.user_id = p_user and m.role = 'parent' and g.status = 'open' order by g.created_at limit 1 for update of g skip locked) returning id into gid;
    end if;
    if oid is null and gid is null then
      select o.id into oid from sticker_orders o where o.user_id = p_user and o.status = 'paid' and private.sticker_kind(o.product_id) = 'space' order by o.created_at limit 1 for update skip locked;
      if oid is null then return jsonb_build_object('ok', false, 'why', 'pay'); end if;
    end if;
    if oid is not null then
      -- 스토어 시험 결제는 돈이 안 들어오므로 전체 하루 10번까지만
      if (select sandbox from sticker_orders where id = oid) and (select count(*) from sticker_ai_jobs j join sticker_orders o on o.id = j.order_id where j.day = d and o.sandbox and j.status <> 'failed') >= 10 then return jsonb_build_object('ok', false, 'why', 'busy'); end if;
      update sticker_orders set status = 'used', used_at = now() where id = oid;
    end if;
  end if;
  update sticker_ai_jobs set status = 'closed', updated_at = now() where user_id = p_user and family_id = p_family and status = 'running';
  insert into sticker_ai_jobs (family_id, user_id, subject, who, style, order_id, gift_id, plan) values (p_family, p_user, p->>'subject', nullif(left(p->>'who', 20), ''), p->>'style', oid, gid, pl) returning id into jid;
  for x in select * from jsonb_array_elements(p->'items') loop
    insert into sticker_ai_items (job_id, i, text, scene, src) values (jid, n, left(x->>'text', 16), left(x->>'scene', 400), case when x->>'src' = 'user' then 'user' else 'auto' end);
    n := n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'job', jid, 'plan', pl, 'model', c.model, 'quality', c.quality, 'price_out', c.price_out, 'price_in_img', c.price_in_img, 'price_in_txt', c.price_in_txt);
end $function$;

create or replace function public.sticker_order_add(p_user uuid, p_platform text, p_tx text, p_order text, p_product text, p_sandbox boolean) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare o sticker_orders%rowtype; c sticker_ai_config%rowtype; k text := private.sticker_kind(p_product);
begin
  select * into c from sticker_ai_config where id = 1;
  insert into sticker_orders (user_id, platform, tx, store_order, product_id, sandbox, krw) values (p_user, p_platform, p_tx, p_order, p_product, coalesce(p_sandbox, false), case k when 'me' then c.krw_me when 'up' then c.krw_up else c.price_krw end) on conflict (platform, tx) do nothing;
  select * into o from sticker_orders where platform = p_platform and tx = p_tx;
  if o.user_id <> p_user then return jsonb_build_object('ok', false, 'why', 'other_user'); end if;
  return jsonb_build_object('ok', true, 'status', o.status, 'kind', private.sticker_kind(o.product_id));
end $function$;

-- 선물 알림: 스페이스 선물은 그 집 엄마·아빠에게, 한 사람 선물은 받는 사람에게만
create or replace function private.sticker_gift_tell_to(p_id uuid, p_family uuid, p_from uuid, p_to uuid) returns void language plpgsql security definer set search_path to 'public' as $function$
begin
  insert into notify_queue (tbl, record, run_after) select 'sticker_gift', jsonb_build_object('id', k.id, 'family_id', p_family, 'created_by', p_from, 'to', p_to, 'name', k.name, 'n', cardinality(k.paths)), now() from sticker_packs k where k.id = p_id;
  perform notify_kick_now();
exception when others then null;
end $function$;

-- 다 그린 것을 저장. p_mode: me 나만 · space 스페이스와 같이(p_share 범위) · gift 스페이스에 선물 · to 한 사람(p_to)에게 선물. 다시 불러도 한 번만 저장됨
create or replace function public.sticker_pack_make2(p_job uuid, p_family uuid, p_name text, p_paths text[], p_mode text, p_share text default 'all', p_to uuid default null) returns uuid language plpgsql security definer set search_path to 'public' as $function$
declare uid uuid := auth.uid(); j sticker_ai_jobs%rowtype; m members%rowtype; r members%rowtype; rid uuid; x text; fid uuid := p_family; own uuid := auth.uid(); sh text := 'me';
begin
  select * into j from sticker_ai_jobs where id = p_job and user_id = uid for update;
  if j.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if j.status = 'saved' and j.pack_id is not null then return j.pack_id; end if;
  if j.status <> 'running' or j.base_hash is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into m from members where user_id = uid and family_id = p_family limit 1;
  if m.user_id is null or p_mode is null or p_mode not in ('me', 'space', 'gift', 'to') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_mode in ('space', 'gift') and j.plan <> 'space' then raise exception 'need_up'; end if;
  if coalesce(cardinality(p_paths), 0) = 0 then raise exception '스티커를 하나 이상 넣어주세요'; end if;
  if cardinality(p_paths) > 60 then raise exception '한 묶음에 60개까지 넣을 수 있어요'; end if;
  foreach x in array p_paths loop if x is null or x not like uid::text || '/stickers/%' then raise exception 'bad_path'; end if; end loop;
  if p_mode = 'space' then
    if not (m.role = 'parent' or coalesce(m.chon, 99) < 99) then raise exception 'forbidden' using errcode = '42501'; end if;
    if p_share is null or p_share not in ('all', 'family', 'parents') then raise exception 'bad_share'; end if; sh := p_share;
  elsif p_mode = 'gift' then
    if m.role = 'parent' then raise exception 'forbidden' using errcode = '42501'; end if; sh := 'all';
  elsif p_mode = 'to' then
    select * into r from members where user_id = p_to and family_id = p_family limit 1;
    if r.user_id is null or p_to = uid or regexp_replace(coalesce(r.phone, ''), '\D', '', 'g') = regexp_replace(coalesce(m.phone, ''), '\D', '', 'g') then raise exception 'forbidden' using errcode = '42501'; end if;
    if exists (select 1 from blocks b where b.active and b.blocker_phone = regexp_replace(coalesce(r.phone, ''), '\D', '', 'g') and b.blocked_phone = regexp_replace(coalesce(m.phone, ''), '\D', '', 'g')) then raise exception '지금은 이분에게 선물할 수 없어요'; end if;
    own := p_to;
  end if;
  if sh = 'me' then
    fid := coalesce(sticker_home(own), p_family);
    if (select count(*) from sticker_packs k where k.created_by = own and k.share = 'me' and not k.gift and not k.hidden) >= 30 then raise exception '%', case when p_mode = 'to' then '받는 분의 이모티콘이 꽉 차서 선물할 수 없어요' else '나만 쓰는 묶음은 30개까지 만들 수 있어요' end; end if;
  elsif (select count(*) from sticker_packs k where k.family_id = fid and not k.hidden and k.share <> 'me') >= 30 then raise exception '이 스페이스의 묶음이 30개로 꽉 찼어요. 나만 쓰기로 저장해 주세요'; end if;
  insert into sticker_packs (family_id, name, paths, created_by, share, gift, gift_at, plan, given_by)
    values (fid, left(btrim(p_name), 20), p_paths, own, sh, p_mode = 'gift', case when p_mode in ('gift', 'to') then now() end, j.plan, case when p_mode = 'to' then uid end) returning sticker_packs.id into rid;
  update sticker_ai_jobs set status = 'saved', pack_id = rid, updated_at = now() where id = p_job;
  if p_mode = 'gift' then perform private.sticker_gift_tell(rid); elsif p_mode = 'to' then perform private.sticker_gift_tell_to(rid, p_family, uid, p_to); end if;
  return rid;
end $function$;

-- 나만 쓰는 묶음 → 스페이스와 같이 쓰기 (2,000원권 하나를 씀. 무료 가족은 그냥)
create or replace function public.sticker_pack_up(p_id uuid, p_family uuid, p_share text) returns text language plpgsql security definer set search_path to 'public' as $function$
declare k sticker_packs%rowtype; oid uuid;
begin
  if not coalesce(sticker_can_edit(p_id), false) then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into k from sticker_packs where id = p_id for update;
  if k.gift or p_share is null or p_share not in ('all', 'family', 'parents') then raise exception 'bad_share'; end if;
  if not exists (select 1 from members m where m.family_id = p_family and m.user_id = auth.uid() and (m.role = 'parent' or coalesce(m.chon, 99) < 99)) then raise exception 'forbidden' using errcode = '42501'; end if;
  if (select count(*) from sticker_packs x where x.family_id = p_family and not x.hidden and x.share <> 'me' and x.id <> p_id) >= 30 then raise exception '이 스페이스의 묶음이 30개로 꽉 찼어요'; end if;
  if k.plan <> 'space' and sticker_free_home(auth.uid()) is null then
    select o.id into oid from sticker_orders o where o.user_id = auth.uid() and o.status = 'paid' and private.sticker_kind(o.product_id) = 'up' order by o.created_at limit 1 for update skip locked;
    if oid is null then raise exception 'pay'; end if;
    update sticker_orders set status = 'used', used_at = now(), pack_id = p_id where id = oid;
  end if;
  update sticker_packs set plan = 'space', family_id = p_family, share = p_share, up_at = case when k.plan <> 'space' then now() else up_at end where id = p_id;
  return p_share;
end $function$;

create or replace function public.sticker_pack_share(p_id uuid, p_share text default null) returns text language plpgsql security definer set search_path to 'public' as $function$
declare k sticker_packs%rowtype;
begin
  if not sticker_can_edit(p_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into k from sticker_packs where id = p_id;
  if p_share is not null then
    if p_share not in ('all', 'family', 'parents', 'me') or (k.gift and p_share = 'me') then raise exception 'bad_share'; end if;
    if k.plan = 'me' and p_share <> 'me' then raise exception 'need_up'; end if;   -- 나만 쓰는 묶음은 sticker_pack_up 으로 바꾼 뒤에
    -- 친구는 선물로만 남의 스페이스에 내놓을 수 있음
    if not k.gift and p_share <> 'me' and not exists (select 1 from members m where m.family_id = k.family_id and m.user_id = auth.uid() and (m.role = 'parent' or coalesce(m.chon, 99) < 99)) then raise exception 'forbidden' using errcode = '42501'; end if;
    update sticker_packs set share = p_share where id = p_id;
  end if;
  return (select share from sticker_packs where id = p_id);
end $function$;

create or replace function public.sticker_pack_gift(p_id uuid, p_family uuid) returns boolean language plpgsql security definer set search_path to 'public' as $function$
declare k sticker_packs%rowtype;
begin
  select * into k from sticker_packs where id = p_id and not hidden and not gift and created_by = auth.uid() and given_by is null for update;   -- 선물받은 것은 다시 선물할 수 없음
  if k.id is null or not exists (select 1 from members m where m.user_id = auth.uid() and m.family_id = p_family and m.role <> 'parent') then raise exception 'forbidden' using errcode = '42501'; end if;
  if k.plan = 'me' then raise exception 'need_up'; end if;
  if (select count(*) from sticker_packs x where x.family_id = p_family and not x.hidden and x.share <> 'me' and x.id <> p_id) >= 30 then raise exception '이 스페이스의 묶음이 30개로 꽉 찼어요'; end if;
  update sticker_packs set family_id = p_family, gift = true, gift_at = now(), share = 'all', owner_hidden = false, space_hidden = false, space_hidden_by = null, space_hidden_at = null where id = p_id;
  perform private.sticker_gift_tell(p_id);
  return true;
end $function$;

create or replace function public.sticker_pack_info(p_id uuid) returns jsonb language sql stable security definer set search_path to 'public' as $function$
  select jsonb_build_object('mine', sticker_can_edit(k.id), 'parent', sticker_is_parent(k.family_id), 'share', k.share, 'hidden', k.space_hidden, 'gift', k.gift, 'plan', k.plan, 'given', k.given_by is not null,
      'can_share', k.gift or exists (select 1 from members m where m.family_id = k.family_id and m.user_id = auth.uid() and (m.role = 'parent' or coalesce(m.chon, 99) < 99)),
      'by', case when k.given_by is not null then (select m.nickname from members m where m.user_id = k.given_by and m.family_id in (select x.family_id from members x where x.user_id = auth.uid()) order by m.joined_at limit 1)
        else (select m.nickname from members m where m.family_id = k.family_id and m.user_id = k.created_by limit 1) end, 'space', (select f.baby_name from families f where f.id = k.family_id),
      'up', case when k.plan = 'me' and not k.gift then (select jsonb_build_object('krw', c.krw_up, 'product', c.product_up, 'android', c.pay_android, 'ios', c.pay_ios, 'free', sticker_free_home(auth.uid()) is not null, 'credits', private.sticker_paid(auth.uid(), 'up')) from sticker_ai_config c where c.id = 1) end)
    from sticker_packs k where k.id = p_id and not k.hidden and (sticker_can_edit(k.id) or sticker_is_parent(k.family_id));
$function$;

create or replace function public.admin_sticker_pay(p jsonb default null) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare d date := (now() at time zone 'Asia/Seoul')::date;
begin
  if not admin_ok() then raise exception 'forbidden'; end if;
  if p is not null then update sticker_ai_config set pay_android = coalesce((p->>'pay_android')::boolean, pay_android), pay_ios = coalesce((p->>'pay_ios')::boolean, pay_ios),
    gift_on = coalesce((p->>'gift_on')::boolean, gift_on), paid_regen = greatest(least(coalesce((p->>'paid_regen')::int, paid_regen), 100), 0), updated_at = now() where id = 1; end if;
  return (select jsonb_build_object('pay_android', c.pay_android, 'pay_ios', c.pay_ios, 'product_id', c.product_id, 'price_krw', c.price_krw, 'paid_regen', c.paid_regen, 'gift_on', c.gift_on, 'gifts', (select count(*) from sticker_gifts), 'gifts_used', (select count(*) from sticker_gifts where status = 'used'),
    'items', jsonb_build_array(jsonb_build_object('id', c.product_me, 'krw', c.krw_me, 'name', '나만 쓰기'), jsonb_build_object('id', c.product_id, 'krw', c.price_krw, 'name', '같이 쓰기'), jsonb_build_object('id', c.product_up, 'krw', c.krw_up, 'name', '같이 쓰기로 바꾸기')),
    'gift_cost', (select coalesce(sum(cost_usd), 0) from sticker_ai_jobs where gift_id is not null),
    'month', (select count(*) from sticker_orders where not sandbox and (created_at at time zone 'Asia/Seoul')::date >= date_trunc('month', d)::date),
    'month_krw', (select coalesce(sum(coalesce(krw, c.price_krw)), 0) from sticker_orders where not sandbox and (created_at at time zone 'Asia/Seoul')::date >= date_trunc('month', d)::date),
    'all', (select count(*) from sticker_orders where not sandbox), 'test', (select count(*) from sticker_orders where sandbox), 'unused', (select count(*) from sticker_orders where not sandbox and status = 'paid'))
    from sticker_ai_config c where c.id = 1);
end $function$;

-- 있던 함수에 조금씩: 숨긴 묶음 목록의 '선물받음' 표시, 받은 사람은 어디서든 그림이 보이게, 결제를 켠 뒤에는 옛 저장 길을 닫음
do $do$
declare s text; f text;
begin
  s := pg_get_functiondef('public.sticker_space_hidden()'::regprocedure);
  if s not like '%given_by%' then
    s := replace(s, $a$'mine', not k.gift and k.created_by = auth.uid(), 'gift', k.gift,$a$, $a$'mine', not k.gift and k.given_by is null and k.created_by = auth.uid(), 'gift', k.gift or k.given_by is not null,$a$);
    s := replace(s, $a$(select o.nickname from members o where o.family_id = k.family_id and o.user_id = k.created_by limit 1)$a$, $a$(select o.nickname from members o where o.user_id = coalesce(k.given_by, k.created_by) and o.family_id in (select x.family_id from members x where x.user_id = auth.uid()) order by (o.family_id = k.family_id) desc limit 1)$a$);
    if s not like '%given_by is null and%' or s not like '%coalesce(k.given_by%' then raise exception 'patch space_hidden'; end if; execute s;
  end if;
  s := pg_get_functiondef('public.can_see_photo(text)'::regprocedure);
  if s not like '%k.created_by = auth.uid()%' then
    s := replace(s, $a$    or exists (select 1 from sticker_packs k join members m$a$, $a$    or exists (select 1 from sticker_packs k where k.paths @> array[p_path] and not k.hidden and not k.gift and k.created_by = auth.uid())
    or exists (select 1 from sticker_packs k join members m$a$);
    if s not like '%k.created_by = auth.uid()%' then raise exception 'patch can_see_photo'; end if; execute s;
  end if;
  foreach f in array array['public.sticker_pack_make(uuid,text,text[],text)', 'public.sticker_pack_save_to(uuid,text,text[])', 'public.sticker_pack_save(uuid,text,text[])'] loop
    s := pg_get_functiondef(f::regprocedure);
    if s not like '%old_app%' then
      s := regexp_replace(s, E'\nbegin\n', E'\nbegin\n  if ' || case when f like '%save(%' then 'p_id is null and ' else '' end || $a$sticker_free_home(auth.uid()) is null and exists (select 1 from sticker_ai_config where id = 1 and (pay_android or pay_ios)) then raise exception '앱을 완전히 껐다 켠 뒤 다시 저장해 주세요'; end if;   -- old_app: 결제를 켠 뒤에는 새 저장(sticker_pack_make2)만$a$ || E'\n');
      if s not like '%old_app%' then raise exception 'patch %', f; end if; execute s;
    end if;
  end loop;
end $do$;

revoke all on function public.sticker_pack_make2(uuid, uuid, text, text[], text, text, uuid), public.sticker_pack_up(uuid, uuid, text) from public, anon;
grant execute on function public.sticker_pack_make2(uuid, uuid, text, text[], text, text, uuid), public.sticker_pack_up(uuid, uuid, text) to authenticated;
revoke all on function private.sticker_kind(text), private.sticker_paid(uuid, text), private.sticker_gift_tell_to(uuid, uuid, uuid, uuid) from public, anon, authenticated;
