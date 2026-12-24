-- 위젯: 아기가 둘 이상이면 이름을 눌러 다음 아기로 바꿀 수 있게 목록을 같이 보냄 (하나면 null)
do $do$
declare s text := pg_get_functiondef('private.widget_view(uuid,uuid,uuid,boolean,int,text,uuid)'::regprocedure); t text;
begin
  t := replace(s, $a$'gender', b.baby_gender),$a$, $a$'gender', b.baby_gender),
    'babies', (select case when count(*) > 1 then jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'gender', x.g) order by x.n) end from (
      select id, coalesce(nullif(baby_first, ''), nullif(baby_name, ''), '아기') as name, baby_gender as g, row_number() over (order by sort nulls last, created_at) as n
      from babies where family_id = p_family order by sort nulls last, created_at limit 8) x),$a$);
  if t = s then raise exception 'g1'; end if; execute t;
end $do$;
