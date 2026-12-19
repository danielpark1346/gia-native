do $$
declare f text;
begin
  foreach f in array array['is_member()','is_parent()','my_chon()','can_see_post(uuid)','can_see_photo(text)',
    'join_family(text,text)','set_nickname(text)','get_family()','update_family(text,date,integer)','set_family_password(text)']
  loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
