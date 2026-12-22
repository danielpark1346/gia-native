-- 가족에 엄마·아빠(관리자)가 한 명도 안 남게 되는 역할 변경을 막음 (실수로 자기 번호를 친척으로 다시 초대하는 경우 등)
create or replace function public.members_last_parent_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is not null and old.role = 'parent' and new.role is distinct from 'parent'
     and not exists (select 1 from members m where m.family_id = old.family_id and m.role = 'parent' and m.phone is distinct from old.phone) then
    raise exception '엄마·아빠가 한 명은 있어야 해요. 다른 부모를 먼저 지정해 주세요.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger members_last_parent_guard before update of role on public.members
  for each row execute function public.members_last_parent_guard();
