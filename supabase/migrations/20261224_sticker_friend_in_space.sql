-- 이모티콘: 가족·친척인 스페이스 것은 어디서나, 친구로 간 스페이스 것은 그 스페이스를 보는 동안만 쓰고 볼 수 있음. 고치기는 부모와 (친구가 아닌) 만든 사람만
do $do$ declare s text; t text; begin
  s := pg_get_functiondef('public.my_sticker_packs()'::regprocedure);
  t := replace(s, 'bool_or(m.role = ''parent'' or k.created_by = auth.uid())', 'bool_or(m.role = ''parent'' or (k.created_by = auth.uid() and coalesce(m.chon, 99) < 99))');
  t := replace(t, '(m.role = ''parent'' or coalesce(m.chon, 99) < 99)' || E'\n   group by', '(m.role = ''parent'' or coalesce(m.chon, 99) < 99 or k.family_id = my_family())' || E'\n   group by');
  if position('k.family_id = my_family())' || E'\n   group by' in t) = 0 or position('coalesce(m.chon, 99) < 99))' in t) = 0 then raise exception 'my_sticker_packs: 바꿀 곳을 못 찾음'; end if; execute t;
  s := pg_get_functiondef('public.can_see_photo(text)'::regprocedure);
  t := replace(s, 'where k.paths @> array[p_path] and not k.hidden and (m.role = ''parent'' or coalesce(m.chon, 99) < 99))', 'where k.paths @> array[p_path] and not k.hidden and (m.role = ''parent'' or coalesce(m.chon, 99) < 99 or k.family_id = my_family()))');
  if t = s then raise exception 'can_see_photo: 바꿀 곳을 못 찾음'; end if; execute t;
end $do$;
