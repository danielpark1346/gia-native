
create table if not exists public.gonggu (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  descr text,
  brand text,
  image_url text,
  price int,
  orig_price int,
  link text not null,
  starts_at timestamptz default now(),
  ends_at timestamptz,
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.gonggu enable row level security;
create policy gonggu_read on public.gonggu for select to authenticated
  using (active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()));
grant select on public.gonggu to authenticated;

create table if not exists public.gonggu_events (
  id bigint generated always as identity primary key,
  item_id uuid, user_id uuid, family_id uuid, kind text not null, place text, at timestamptz not null default now()
);
alter table public.gonggu_events enable row level security;
revoke all on public.gonggu_events from anon, authenticated;

create or replace function public.gonggu_track(p_item uuid, p_kind text, p_place text, p_family uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or p_kind not in ('view','click','open') then return; end if;
  if p_kind = 'view' and exists (select 1 from gonggu_events where user_id = auth.uid() and item_id is not distinct from p_item and kind = 'view' and place is not distinct from p_place and at > now() - interval '30 minutes') then return; end if;
  insert into gonggu_events(item_id, user_id, family_id, kind, place) values (p_item, auth.uid(), p_family, p_kind, left(p_place, 20));
end $$;
grant execute on function public.gonggu_track(uuid, text, text, uuid) to authenticated;

-- 관리자: 전체 목록(+성과)
create or replace function public.admin_gonggu() returns json
language plpgsql stable security definer set search_path to 'public' as $$
declare r json;
begin
  if not admin_ok() then raise exception 'forbidden'; end if;
  select coalesce(json_agg(json_build_object('id', g.id, 'title', g.title, 'descr', g.descr, 'brand', g.brand, 'image_url', g.image_url, 'price', g.price, 'orig_price', g.orig_price,
      'link', g.link, 'starts_at', g.starts_at, 'ends_at', g.ends_at, 'active', g.active, 'sort', g.sort, 'created_at', g.created_at,
      'views', (select count(*) from gonggu_events e where e.item_id = g.id and e.kind = 'view'),
      'clicks', (select count(*) from gonggu_events e where e.item_id = g.id and e.kind = 'click'),
      'clickers', (select count(distinct user_id) from gonggu_events e where e.item_id = g.id and e.kind = 'click'),
      'clicks_7d', (select count(*) from gonggu_events e where e.item_id = g.id and e.kind = 'click' and e.at > now() - interval '7 days'),
      'by_place', (select json_object_agg(place, n) from (select place, count(*) n from gonggu_events e where e.item_id = g.id and e.kind = 'click' group by place) z)
    ) order by g.active desc, g.sort, g.created_at desc), '[]'::json)
  into r from gonggu g;
  return json_build_object('items', r, 'story_opens', (select count(*) from gonggu_events where kind = 'open'),
    'story_openers', (select count(distinct user_id) from gonggu_events where kind = 'open'));
end $$;
grant execute on function public.admin_gonggu() to authenticated;

create or replace function public.admin_gonggu_save(p jsonb) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare v uuid := nullif(p->>'id','')::uuid;
begin
  if not admin_ok() then raise exception 'forbidden'; end if;
  if coalesce(trim(p->>'title'),'') = '' or coalesce(trim(p->>'link'),'') = '' then raise exception '상품명과 링크는 필수예요'; end if;
  if v is null then
    insert into gonggu(title, descr, brand, image_url, price, orig_price, link, starts_at, ends_at, active, sort)
    values (p->>'title', nullif(p->>'descr',''), nullif(p->>'brand',''), nullif(p->>'image_url',''), nullif(p->>'price','')::int, nullif(p->>'orig_price','')::int,
            p->>'link', coalesce(nullif(p->>'starts_at','')::timestamptz, now()), nullif(p->>'ends_at','')::timestamptz, coalesce((p->>'active')::boolean, true), coalesce(nullif(p->>'sort','')::int, 0))
    returning id into v;
  else
    update gonggu set title = p->>'title', descr = nullif(p->>'descr',''), brand = nullif(p->>'brand',''), image_url = nullif(p->>'image_url',''),
      price = nullif(p->>'price','')::int, orig_price = nullif(p->>'orig_price','')::int, link = p->>'link',
      starts_at = coalesce(nullif(p->>'starts_at','')::timestamptz, starts_at), ends_at = nullif(p->>'ends_at','')::timestamptz,
      active = coalesce((p->>'active')::boolean, active), sort = coalesce(nullif(p->>'sort','')::int, sort), updated_at = now()
    where id = v;
  end if;
  return v;
end $$;
grant execute on function public.admin_gonggu_save(jsonb) to authenticated;

-- 공구 이미지용 공개 버킷 (관리자만 업로드)
insert into storage.buckets (id, name, public) values ('gonggu', 'gonggu', true) on conflict (id) do nothing;
create policy gonggu_admin_upload on storage.objects for insert to authenticated with check (bucket_id = 'gonggu' and public.admin_ok());
create policy gonggu_admin_update on storage.objects for update to authenticated using (bucket_id = 'gonggu' and public.admin_ok());
