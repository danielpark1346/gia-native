-- 엄마/아빠 구분 칸 (메시지 요청 규칙: 엄마→엄마쪽, 아빠→아빠쪽). 기존 엄마·아빠는 별명 글자로 판단한 값을 채움
alter table public.members add column if not exists parent_kind text check (parent_kind in ('mom','dad'));
update public.members set parent_kind = case when nickname ~* '엄마|맘|mom' then 'mom' when nickname ~* '아빠|파파|dad' then 'dad' end
 where role = 'parent' and parent_kind is null;

create or replace function public.set_parent_kind(p_kind text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if p_kind is not null and p_kind not in ('mom','dad') then raise exception 'bad_kind'; end if;
  update members set parent_kind = p_kind
   where user_id = auth.uid() and family_id = public.active_family() and role = 'parent';
  if not found then raise exception 'forbidden'; end if;
end $$;
revoke all on function public.set_parent_kind(text) from public, anon;
grant execute on function public.set_parent_kind(text) to authenticated;

create or replace function public.chat_both_parents(p_family uuid, p_a text, p_b text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1
    from members a join members b on b.family_id = a.family_id and b.phone = p_b
    cross join lateral (select
      case when a.role = 'parent' then (case a.parent_kind when 'mom' then 'M' when 'dad' then 'P' else 'B' end) else a.side end as sa,
      case when b.role = 'parent' then (case b.parent_kind when 'mom' then 'M' when 'dad' then 'P' else 'B' end) else b.side end as sb) s
    where a.family_id = p_family and a.phone = p_a
      and (
        (a.role = 'parent' and (b.role = 'parent' or s.sa = 'B' or s.sb = 'B' or s.sb = s.sa))
        or (a.role <> 'parent' and coalesce(a.chon, 99) <= 1 and (b.role = 'parent' or coalesce(b.chon, 99) <= 1)
            and (s.sa = 'B' or s.sb = 'B' or s.sa = s.sb))
      ));
$$;
