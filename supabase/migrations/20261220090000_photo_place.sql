-- 사진·영상 찍은 위치: 파일 안 GPS(아이폰 사진 EXIF, 영상 ISO6709)를 올릴 때 읽어 저장 → 뷰어 위에 "서울 송파구 잠실동"처럼 표시
-- place(동네 이름)는 서버 함수(media op 'place')가 좌표로 찾아서 채움. 같은 동네(약 100m)는 geo_cache로 한 번만 찾음
alter table public.post_photos add column if not exists lat double precision, add column if not exists lng double precision, add column if not exists place text;
create table if not exists private.geo_cache (k text primary key, place text, created_at timestamptz not null default now());
-- 서버 함수용: 동네 이름이 아직 없는 위치 있는 사진들 (최대 n개)
create or replace function public.photos_need_place(p_paths text[] default null, p_n int default 20)
returns table(id uuid, lat double precision, lng double precision) language sql stable security definer set search_path = public as $$
  select ph.id, ph.lat, ph.lng from post_photos ph
  where ph.lat is not null and ph.lng is not null and ph.place is null and (p_paths is null or ph.path = any(p_paths))
  order by ph.id limit least(coalesce(p_n, 20), 50);
$$;
create or replace function public.geo_get(p_k text) returns text language sql stable security definer set search_path = public, private as $$ select place from private.geo_cache where k = p_k $$;
create or replace function public.geo_put(p_k text, p_place text) returns void language sql security definer set search_path = public, private as $$
  insert into private.geo_cache(k, place) values (p_k, p_place) on conflict (k) do update set place = excluded.place $$;
create or replace function public.photo_set_place(p_id uuid, p_place text) returns void language sql security definer set search_path = public as $$
  update post_photos set place = p_place where id = p_id $$;
revoke all on function public.photos_need_place(text[], int), public.geo_get(text), public.geo_put(text, text), public.photo_set_place(uuid, text) from public, anon, authenticated;
grant execute on function public.photos_need_place(text[], int), public.geo_get(text), public.geo_put(text, text), public.photo_set_place(uuid, text) to service_role;
