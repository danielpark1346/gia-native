-- 혜택 '관심 없음': 사람마다 따로. 아침 소식·새 혜택·혜택 목록·신혼 혜택에서 모두 빠지고 다음 혜택이 그 자리를 채움
alter table public.ai_prefs add column if not exists gov_no text[] not null default '{}';

-- 구와 정부에 같은 이름으로 두 번 올라온 것은 같은 혜택으로 봄 (앱의 aiKey와 같은 규칙)
create or replace function private.gov_key(p text) returns text language sql immutable set search_path to '' as $$
  select regexp_replace(coalesce(p, ''), '[^가-힣0-9A-Za-z]|사업$', '', 'g')
$$;

do $do$
declare f text; g text;
begin
  f := pg_get_functiondef('private.gov_items'::regproc);
  if f !~ 'gov_no' then
    g := replace(f, 'where not b.gone and b.stages && (select a from st)', 'where not b.gone and b.stages && (select a from st)
      and not exists (select 1 from unnest(p.gov_no) z where private.gov_key(z) = private.gov_key(b.name))   -- 관심 없음');
    if g = f then raise exception 'gov_items'; end if; execute g;
  end if;
  f := pg_get_functiondef('private.ai_prefs_json'::regproc);
  if f !~ 'gov_no' then
    g := replace(f, '''kids'', p.kids,', '''kids'', p.kids, ''gov_no'', p.gov_no,');
    if g = f then raise exception 'ai_prefs_json'; end if; execute g;
  end if;
end $do$;

-- 관심 없음 켜기/되돌리기. p_msg: 어느 말풍선에서 눌렀는지, p_new: 그 자리에 대신 넣은 혜택(다시 열어도 그대로 보이게)
create or replace function public.gov_hide(p_name text, p_on boolean default true, p_msg bigint default null, p_new jsonb default null)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
declare v_fam uuid := private.ai_fam(); r ai_prefs; k text := private.gov_key(p_name);
begin
  if v_fam is null or k = '' or length(p_name) > 200 then return null; end if;
  insert into ai_prefs (user_id, family_id) values (auth.uid(), v_fam) on conflict do nothing;
  update ai_prefs set
    gov_no = (select coalesce(array_agg(z order by o), '{}') from (
        select z, o from unnest(gov_no) with ordinality u(z, o) where private.gov_key(z) <> k
        union all select btrim(p_name), 1000000 where p_on
        order by o desc limit 300) q),
    gov_told = case when p_on and p_new ->> 'id' is not null and not (p_new ->> 'id') = any(gov_told)
        and exists (select 1 from gov_benefits b where b.id = p_new ->> 'id') then gov_told || (p_new ->> 'id') else gov_told end,
    updated_at = now()
  where user_id = auth.uid() and family_id = v_fam returning * into r;
  if p_on and p_msg is not null and jsonb_typeof(p_new) = 'object' and pg_column_size(p_new) <= 4000 then
    update ai_msgs set data = data || jsonb_build_object('sw', coalesce(data -> 'sw', '{}'::jsonb) || jsonb_build_object(k, p_new))
      where id = p_msg and user_id = auth.uid() and family_id = v_fam and role = 'ai' and jsonb_typeof(data) = 'object' and pg_column_size(data) < 60000;
  end if;
  return private.ai_prefs_json(r);
end $function$;
revoke all on function public.gov_hide(text, boolean, bigint, jsonb) from public, anon;
grant execute on function public.gov_hide(text, boolean, bigint, jsonb) to authenticated;
revoke all on function private.gov_key(text) from public, anon, authenticated;
