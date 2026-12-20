-- 아기별 수유 알림 끄기("알림 없음"). 간격은 그대로 두고(다음 수유 표시·다시 켤 때 사용) 알림만 끔.
-- 앱은 간격 0을 보내면 '끄기', 다른 값을 보내면 '켜기 + 그 간격'. (함수 모양을 안 바꿔서 옛 앱도 그대로 동작)
alter table public.babies add column if not exists feed_alarm boolean not null default true;

create or replace function public.update_baby(p_id uuid, p_first text default null, p_surname text default null, p_gender text default null, p_birth date default null, p_feed_interval_min integer default null, p_photo text default null)
returns void language plpgsql security definer set search_path to 'public' as $function$
begin
  if not is_parent() then raise exception 'forbidden'; end if;
  if p_gender is not null and p_gender not in ('M','F') then raise exception 'bad_gender'; end if;
  update public.babies set
    baby_surname = case when p_surname is null then baby_surname else nullif(trim(p_surname),'') end,
    baby_first   = coalesce(nullif(trim(p_first),''), baby_first),
    baby_gender  = coalesce(p_gender, baby_gender),
    baby_birth   = p_birth,
    baby_photo   = case when p_photo is null then baby_photo else nullif(p_photo,'') end,
    feed_alarm   = case when p_feed_interval_min is null then feed_alarm else p_feed_interval_min <> 0 end,
    feed_interval_min = greatest(30, least(600, coalesce(nullif(p_feed_interval_min, 0), feed_interval_min)))
  where id = p_id and family_id = my_family();
  update public.babies set baby_name = coalesce(baby_surname,'')||coalesce(baby_first,'') where id = p_id and family_id = my_family();
end $function$;

create or replace function public.add_baby(p_first text, p_surname text default null, p_gender text default null, p_birth date default null, p_feed_interval_min integer default 180)
returns uuid language plpgsql security definer set search_path to 'public' as $function$
declare v_id uuid; v_fam uuid := my_family(); v_sort int;
begin
  if not is_parent() then raise exception 'forbidden'; end if;
  if nullif(trim(p_first),'') is null then raise exception 'name_required'; end if;
  if p_gender is not null and p_gender not in ('M','F') then raise exception 'bad_gender'; end if;
  select coalesce(max(sort),-1)+1 into v_sort from public.babies where family_id = v_fam;
  insert into public.babies (family_id, baby_first, baby_surname, baby_name, baby_gender, baby_birth, feed_interval_min, feed_alarm, sort)
  values (v_fam, trim(p_first), nullif(trim(p_surname),''), coalesce(nullif(trim(p_surname),''),'')||trim(p_first), p_gender, p_birth,
          greatest(30,least(600,coalesce(nullif(p_feed_interval_min, 0),180))), coalesce(p_feed_interval_min, 180) <> 0, v_sort)
  returning id into v_id;
  return v_id;
end $function$;

create or replace function public.get_babies() returns json language sql stable security definer set search_path to 'public' as $function$
  select coalesce((select json_agg(row_to_json(t) order by t.sort, t.created_at)
    from (select id, baby_first, baby_surname, baby_name, baby_gender, baby_birth, baby_photo, feed_interval_min, feed_alarm, sort, created_at from public.babies where family_id = my_family()) t), '[]'::json)
  where is_member();
$function$;

create or replace function public.my_babies() returns json language sql stable security definer set search_path to 'public' as $function$
  select coalesce((select json_agg(row_to_json(t) order by t.fam_is_parent desc, t.family_id, t.sort, t.created_at)
    from (
      select b.id, b.family_id, b.baby_first, b.baby_surname, b.baby_name, b.baby_gender, b.baby_birth,
             b.baby_photo, b.feed_interval_min, b.feed_alarm, b.sort, b.created_at,
             m.role as my_role, m.chon as my_chon_v, (m.role='parent') as fam_is_parent, coalesce(nullif(f.baby_first, ''), f.baby_name) as space_name
      from babies b
      join members m on m.family_id = b.family_id and m.user_id = auth.uid()
      join families f on f.id = b.family_id
    ) t), '[]'::json);
$function$;

-- 알림을 끈 아기는 수유 알림을 보내지 않음
create or replace function public.feed_due_claim()
returns table(baby_id uuid, family_id uuid, baby_first text, baby_name text, interval_min integer, last_at timestamp with time zone)
language sql security definer set search_path to 'public' as $function$
  update babies b set last_feed_notified = b.feed_due_log
  where b.feed_alarm and b.feed_due_at <= now() and b.feed_due_at >= now() - interval '60 minutes'
    and b.feed_due_log is not null and b.last_feed_notified is distinct from b.feed_due_log
  returning b.id, b.family_id, b.baby_first, b.baby_name, coalesce(b.feed_interval_min, 180),
            b.feed_due_at - make_interval(mins => coalesce(b.feed_interval_min, 180));
$function$;
