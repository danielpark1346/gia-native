-- 나모: "외할머니가 올린 사진"처럼 사람을 말하면 그 사람이 올린 것만. p_what = 'photo:외할머니'
do $do$ declare s text; t text; begin
  s := pg_get_functiondef('public.ai_find(text,timestamptz,timestamptz,uuid)'::regprocedure);
  t := replace(s, 'v_fam uuid := my_family();', 'v_fam uuid := my_family(); v_who text := nullif(split_part(p_what, '':'', 2), '''');');
  t := replace(t, 'if v_fam is null or auth.uid() is null then return null; end if;', 'if v_fam is null or auth.uid() is null then return null; end if; p_what := split_part(p_what, '':'', 1);');
  t := replace(t, 'from posts p join post_photos x on x.post_id = p.id where p.family_id = v_fam
          and case when', 'from posts p join post_photos x on x.post_id = p.id where p.family_id = v_fam
          and (v_who is null or exists (select 1 from members w where w.family_id = v_fam and w.user_id = p.created_by and (position(v_who in replace(w.nickname, '' '', '''')) > 0 or position(replace(w.nickname, '' '', '''') in v_who) > 0)))
          and case when');
  if position('v_who text' in t) = 0 or position('p_what := split_part' in t) = 0 or position('(v_who is null or' in t) = 0 then raise exception '바꿀 곳을 못 찾음'; end if; execute t; end $do$;
