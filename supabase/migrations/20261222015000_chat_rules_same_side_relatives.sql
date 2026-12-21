-- 바로 대화(요청 없이) 규칙. p_a = 말을 건 사람, p_b = 상대. 권한: 0 엄마·아빠, 1 가족, 2 친척, 99 친구
--  · 엄마·아빠끼리 / 엄마 → 엄마쪽 전체, 아빠 → 아빠쪽 전체
--  · 같은 쪽 가족·친척 → 자기 쪽 엄마·아빠
--  · 같은 쪽 가족 ↔ 가족, 가족 ↔ 친척 (친척 ↔ 친척은 요청)
--  · 그 밖(반대쪽, 친구가 먼저 거는 대화 등)은 전부 요청
create or replace function public.chat_both_parents(p_family uuid, p_a text, p_b text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1
    from members a join members b on b.family_id = a.family_id and b.phone = p_b
    cross join lateral (select
      case when a.role = 'parent' then (case a.parent_kind when 'mom' then 'M' when 'dad' then 'P' else 'B' end) else a.side end as sa,
      case when b.role = 'parent' then (case b.parent_kind when 'mom' then 'M' when 'dad' then 'P' else 'B' end) else b.side end as sb,
      coalesce(a.chon, 99) as ca, coalesce(b.chon, 99) as cb) s
    where a.family_id = p_family and a.phone = p_a
      and (
        (a.role = 'parent' and (b.role = 'parent' or s.sa = 'B' or s.sb = 'B' or s.sb = s.sa))
        or (a.role <> 'parent' and (s.sa = 'B' or s.sb = 'B' or s.sa = s.sb) and s.ca <= 2
            and (b.role = 'parent' or (s.cb <= 2 and (s.ca <= 1 or s.cb <= 1))))
      ));
$$;
