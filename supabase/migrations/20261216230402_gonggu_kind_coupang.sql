alter table gonggu add column if not exists kind text not null default 'gonggu';
alter table gonggu drop constraint if exists gonggu_kind_chk;
alter table gonggu add constraint gonggu_kind_chk check (kind in ('gonggu','coupang'));
CREATE OR REPLACE FUNCTION public.admin_gonggu_save(p jsonb)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare v uuid := nullif(p->>'id','')::uuid; k text := coalesce(nullif(p->>'kind',''),'gonggu');
begin
  if not admin_ok() then raise exception 'forbidden'; end if;
  if coalesce(trim(p->>'title'),'') = '' or coalesce(trim(p->>'link'),'') = '' then raise exception '상품명과 링크는 필수예요'; end if;
  if v is null then
    insert into gonggu(kind, title, descr, brand, image_url, price, orig_price, link, starts_at, ends_at, active, sort)
    values (k, p->>'title', nullif(p->>'descr',''), nullif(p->>'brand',''), nullif(p->>'image_url',''), nullif(p->>'price','')::int, nullif(p->>'orig_price','')::int,
            p->>'link', coalesce(nullif(p->>'starts_at','')::timestamptz, now()), nullif(p->>'ends_at','')::timestamptz, coalesce((p->>'active')::boolean, true), coalesce(nullif(p->>'sort','')::int, 0))
    returning id into v;
  else
    update gonggu set kind = k, title = p->>'title', descr = nullif(p->>'descr',''), brand = nullif(p->>'brand',''), image_url = nullif(p->>'image_url',''),
      price = nullif(p->>'price','')::int, orig_price = nullif(p->>'orig_price','')::int, link = p->>'link',
      starts_at = coalesce(nullif(p->>'starts_at','')::timestamptz, starts_at), ends_at = nullif(p->>'ends_at','')::timestamptz,
      active = coalesce((p->>'active')::boolean, active), sort = coalesce(nullif(p->>'sort','')::int, sort), updated_at = now()
    where id = v;
  end if;
  return v;
end $function$;
CREATE OR REPLACE FUNCTION public.admin_gonggu()
 RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare r json;
begin
  if not admin_ok() then raise exception 'forbidden'; end if;
  select coalesce(json_agg(json_build_object('id', g.id, 'kind', g.kind, 'title', g.title, 'descr', g.descr, 'brand', g.brand, 'image_url', g.image_url, 'price', g.price, 'orig_price', g.orig_price,
      'link', g.link, 'starts_at', g.starts_at, 'ends_at', g.ends_at, 'active', g.active, 'sort', g.sort, 'created_at', g.created_at,
      'views', (select count(*) from gonggu_events e where e.item_id = g.id and e.kind = 'view'),
      'clicks', (select count(*) from gonggu_events e where e.item_id = g.id and e.kind = 'click'),
      'clickers', (select count(distinct user_id) from gonggu_events e where e.item_id = g.id and e.kind = 'click'),
      'clicks_7d', (select count(*) from gonggu_events e where e.item_id = g.id and e.kind = 'click' and e.at > now() - interval '7 days'),
      'by_place', (select json_object_agg(place, n) from (select place, count(*) n from gonggu_events e where e.item_id = g.id and e.kind = 'click' group by place) z)
    ) order by g.active desc, g.kind, g.sort, g.created_at desc), '[]'::json)
  into r from gonggu g;
  return json_build_object('items', r, 'story_opens', (select count(*) from gonggu_events where kind = 'open'),
    'story_openers', (select count(distinct user_id) from gonggu_events where kind = 'open'));
end $function$;
