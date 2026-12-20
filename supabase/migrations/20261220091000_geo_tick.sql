-- 위치 → 동네 이름을 DB 예약작업으로 (함수 서버에서는 OpenStreetMap이 막혀서, DB에서 pg_net으로 물어봄)
-- 1분마다: ① 보낸 요청의 답을 읽어 동네 이름 저장 ② 기억해 둔 이름으로 사진 채움 ③ 새 동네 최대 3곳 물어봄(이용 규칙: 천천히)
create table if not exists private.geo_jobs (k text primary key, req_id bigint not null, done boolean not null default false, created_at timestamptz not null default now());

create or replace function private.geo_name(a jsonb) returns text language sql immutable as $$
  select case
    when a is null or a->>'country_code' is null then ''
    when a->>'country_code' <> 'kr' then concat_ws(', ', coalesce(a->>'city', a->>'town', a->>'village', a->>'state'), a->>'country')
    else (select string_agg(x, ' ' order by o) from (
      select distinct on (x) x, o from unnest(array[
        coalesce(case coalesce(a->>'city', a->>'province', a->>'state')
          when '서울특별시' then '서울' when '부산광역시' then '부산' when '대구광역시' then '대구' when '인천광역시' then '인천'
          when '광주광역시' then '광주' when '대전광역시' then '대전' when '울산광역시' then '울산' when '세종특별자치시' then '세종'
          when '제주특별자치도' then '제주' else coalesce(a->>'city', a->>'province', a->>'state') end, ''),
        coalesce(a->>'borough', a->>'county', a->>'city_district', a->>'town', ''),
        coalesce(a->>'suburb', a->>'quarter', a->>'neighbourhood', a->>'village', '')]) with ordinality t(x, o)
      where x <> '' order by x, o) d)
  end $$;

create or replace function private.geo_tick() returns void language plpgsql security definer set search_path = public, private, net as $$
declare j record; r record;
begin
  -- ① 답 읽기
  for j in select g.k, g.req_id, g.created_at, x.status_code, x.content from private.geo_jobs g left join net._http_response x on x.id = g.req_id where not g.done loop
    if j.status_code = 200 then
      begin insert into private.geo_cache(k, place) values (j.k, private.geo_name((j.content::jsonb)->'address'))
        on conflict (k) do update set place = excluded.place; exception when others then null; end;
      update private.geo_jobs set done = true where k = j.k;
    elsif j.status_code is not null or j.created_at < now() - interval '10 minutes' then
      update private.geo_jobs set done = true where k = j.k;   -- 실패: 다음에 다시 물어봄(캐시에 없으니)
    end if;
  end loop;
  -- ② 기억해 둔 이름으로 채우기
  update post_photos ph set place = c.place from private.geo_cache c
  where ph.place is null and ph.lat is not null and c.k = to_char(ph.lat, 'FM990.000') || ',' || to_char(ph.lng, 'FM9990.000');
  -- ③ 새 동네 물어보기 (최대 3곳)
  for r in select distinct on (1) to_char(ph.lat, 'FM990.000') || ',' || to_char(ph.lng, 'FM9990.000') k, round(ph.lat::numeric, 5) lat, round(ph.lng::numeric, 5) lng
           from post_photos ph where ph.place is null and ph.lat is not null
             and not exists (select 1 from private.geo_jobs g where not g.done and g.k = to_char(ph.lat, 'FM990.000') || ',' || to_char(ph.lng, 'FM9990.000'))
             and not exists (select 1 from private.geo_cache c where c.k = to_char(ph.lat, 'FM990.000') || ',' || to_char(ph.lng, 'FM9990.000'))
           limit 3 loop
    insert into private.geo_jobs as gj (k, req_id) values (r.k, net.http_get(
      format('https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=%s&lon=%s&zoom=16&accept-language=ko', r.lat, r.lng),
      headers := '{"User-Agent":"GiaFamilyAlbum/1.0 (https://jia-family-album-me6i.netlify.app)"}'::jsonb))
      on conflict on constraint geo_jobs_pkey do update set req_id = excluded.req_id, done = false, created_at = now();
  end loop;
end $$;
revoke all on function private.geo_tick() from public;
select cron.schedule('geo_tick', '* * * * *', 'select private.geo_tick()');

-- (앞에서 만든 함수 서버용 도우미 4개는 안 씀 → 지우는 SQL은 사용자가 직접 실행)
