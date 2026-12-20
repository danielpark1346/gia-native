-- 사진만 바꿀 때(이름 없이 부르는 부분 수정) 생일이 지워지던 문제: 이름(p_first)을 안 보내면 생일은 그대로 둠.
-- 프로필 저장(이름을 늘 보냄)은 예전처럼 생일을 비울 수도 있음
create or replace function public.update_baby(p_id uuid, p_first text default null, p_surname text default null, p_gender text default null, p_birth date default null, p_feed_interval_min integer default null, p_photo text default null)
returns void language plpgsql security definer set search_path to 'public' as $function$
begin
  if not is_parent() then raise exception 'forbidden'; end if;
  if p_gender is not null and p_gender not in ('M','F') then raise exception 'bad_gender'; end if;
  update public.babies set
    baby_surname = case when p_surname is null then baby_surname else nullif(trim(p_surname),'') end,
    baby_first   = coalesce(nullif(trim(p_first),''), baby_first),
    baby_gender  = coalesce(p_gender, baby_gender),
    baby_birth   = case when p_first is null then coalesce(p_birth, baby_birth) else p_birth end,
    baby_photo   = case when p_photo is null then baby_photo else nullif(p_photo,'') end,
    feed_alarm   = case when p_feed_interval_min is null then feed_alarm else p_feed_interval_min <> 0 end,
    feed_interval_min = greatest(30, least(600, coalesce(nullif(p_feed_interval_min, 0), feed_interval_min)))
  where id = p_id and family_id = my_family();
  update public.babies set baby_name = coalesce(baby_surname,'')||coalesce(baby_first,'') where id = p_id and family_id = my_family();
end $function$;
