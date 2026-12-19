create or replace function public.is_my_folder(p_name text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  begin v := split_part(p_name, '/', 1)::uuid; exception when others then return false; end;
  return v = auth.uid() or is_my_uid(v);
end $$;
revoke execute on function public.is_my_folder(text) from public, anon;
grant execute on function public.is_my_folder(text) to authenticated;

drop policy if exists photos_obj_delete on storage.objects;
create policy photos_obj_delete on storage.objects for delete using (
  bucket_id = 'photos' and (public.is_parent() or public.is_my_folder(name)));
