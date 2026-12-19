-- 광고성 정보 수신 동의(선택) + 광고 공지 푸시는 동의한 사람에게만.
-- (정보통신망법 제50조: 광고성 정보는 미리 동의한 사람에게만, 제목에 '(광고)', 수신거부 방법 안내, 밤 9시~아침 8시는 별도 동의 필요)
create table if not exists public.user_consents (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  terms_at     timestamptz,             -- 이용약관 동의 시각
  privacy_at   timestamptz,             -- 개인정보처리방침 동의 시각
  marketing    boolean not null default false,
  marketing_at timestamptz,             -- 광고 수신 동의/철회를 마지막으로 바꾼 시각 (동의 이력 확인용)
  updated_at   timestamptz not null default now()
);
alter table public.user_consents enable row level security;
drop policy if exists uc_own on public.user_consents;
create policy uc_own on public.user_consents for select to authenticated using (user_id = (select auth.uid()));
-- 쓰기는 아래 함수로만

create or replace function public.set_consents(p_marketing boolean default null, p_terms boolean default null, p_privacy boolean default null)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r user_consents;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  insert into user_consents(user_id) values (me) on conflict (user_id) do nothing;
  update user_consents set
    terms_at     = case when p_terms then coalesce(terms_at, now()) else terms_at end,
    privacy_at   = case when p_privacy then coalesce(privacy_at, now()) else privacy_at end,
    marketing_at = case when p_marketing is not null and p_marketing is distinct from marketing then now() else marketing_at end,
    marketing    = coalesce(p_marketing, marketing),
    updated_at   = now()
  where user_id = me returning * into r;
  return json_build_object('marketing', r.marketing, 'marketing_at', r.marketing_at, 'terms_at', r.terms_at, 'privacy_at', r.privacy_at);
end $$;
revoke all on function public.set_consents(boolean, boolean, boolean) from public, anon;
grant execute on function public.set_consents(boolean, boolean, boolean) to authenticated;

create or replace function public.my_consents()
returns json language sql stable security definer set search_path = public as $$
  select coalesce((select json_build_object('marketing', marketing, 'marketing_at', marketing_at, 'terms_at', terms_at, 'privacy_at', privacy_at)
                   from user_consents where user_id = auth.uid()), json_build_object('marketing', false));
$$;
revoke all on function public.my_consents() from public, anon;
grant execute on function public.my_consents() to authenticated;

-- 공지가 광고인지
alter table public.broadcasts add column if not exists is_ad boolean not null default false;

-- 운영 공지 보내기(광고 여부 포함). 광고는 밤 9시~아침 8시(한국 시간)에 못 보냄
create or replace function public.admin_send_push(p_title text, p_body text, p_url text, p_family_ids uuid[], p_audience text, p_ignore_pref boolean, p_is_ad boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid; h int := extract(hour from now() at time zone 'Asia/Seoul');
begin
  if not admin_ok() then raise exception 'forbidden'; end if;
  if coalesce(trim(p_title),'') = '' then raise exception 'title required'; end if;
  if coalesce(p_is_ad, false) and (h >= 21 or h < 8) then raise exception 'night_ad: 광고 푸시는 밤 9시~아침 8시에 보낼 수 없어요'; end if;
  insert into broadcasts(title, body, url, created_by, family_ids, audience, ignore_pref, is_ad)
  values (p_title, p_body, coalesce(nullif(p_url,''), './'), auth.uid(), nullif(p_family_ids, '{}'), coalesce(p_audience,'all'),
          case when coalesce(p_is_ad,false) then false else coalesce(p_ignore_pref,false) end, coalesce(p_is_ad,false))
  returning id into v;
  return v;
end $$;
revoke all on function public.admin_send_push(text,text,text,uuid[],text,boolean,boolean) from public, anon;
grant execute on function public.admin_send_push(text,text,text,uuid[],text,boolean,boolean) to authenticated;
