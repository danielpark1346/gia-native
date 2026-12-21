-- 초대할 때 '엄마' / '아빠'를 따로 고름 → 초대에 저장해 두고, 그 사람이 들어오면 그대로 적용
alter table public.invites add column if not exists parent_kind text check (parent_kind in ('mom','dad'));
update public.invites i set parent_kind = m.parent_kind
  from public.members m where m.family_id = i.family_id and m.phone = i.phone and m.role = 'parent' and m.parent_kind is not null and i.parent_kind is null;

create or replace function public.members_parent_kind_fill() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.role = 'parent' then
    if new.parent_kind is null then
      select i.parent_kind into new.parent_kind from invites i where i.family_id = new.family_id and i.phone = new.phone limit 1;
    end if;
  else
    new.parent_kind := null;
  end if;
  return new;
end $$;
revoke all on function public.members_parent_kind_fill() from public, anon, authenticated;
create trigger members_parent_kind_fill before insert or update of role on public.members for each row execute function public.members_parent_kind_fill();

create or replace function public.set_member_kind(p_phone text, p_kind text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if not is_parent() then raise exception 'not_allowed'; end if;
  if p_kind is not null and p_kind not in ('mom','dad') then raise exception 'bad_kind'; end if;
  update invites set parent_kind = p_kind where phone = p_phone and family_id = my_family() and role = 'parent';
  update members set parent_kind = p_kind where phone = p_phone and family_id = my_family() and role = 'parent';
end $$;
revoke all on function public.set_member_kind(text, text) from public, anon;
grant execute on function public.set_member_kind(text, text) to authenticated;

create or replace function public.set_parent_kind(p_kind text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_phone text;
begin
  if p_kind is not null and p_kind not in ('mom','dad') then raise exception 'bad_kind'; end if;
  update members set parent_kind = p_kind
   where user_id = auth.uid() and family_id = public.active_family() and role = 'parent' returning phone into v_phone;
  if v_phone is null then raise exception 'forbidden'; end if;
  update invites set parent_kind = p_kind where phone = v_phone and family_id = public.active_family() and role = 'parent';
end $$;
