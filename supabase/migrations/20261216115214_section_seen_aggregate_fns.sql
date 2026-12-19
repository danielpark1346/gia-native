-- 클라이언트: 내 모든 가족의 섹션 미확인 (뱃지 합계 + 활성가족 점 계산용)
create or replace function my_sections_all()
returns table(family_id uuid, section text, cnt int)
language sql security definer set search_path = public as $$
  select family_id, section, cnt from section_seen where user_id = auth.uid() and cnt > 0;
$$;

-- notify(서비스롤): 사용자별 섹션 미확인 총합 (APNs 뱃지의 메시지 외 부분)
create or replace function users_sections_total(p_uids uuid[])
returns table(uid uuid, total int)
language sql as $$
  select user_id, coalesce(sum(cnt),0)::int as total from section_seen where user_id = any(p_uids) group by user_id;
$$;

-- 클라이언트: 알림함 "모두 지우기" → 내 모든 섹션 0
create or replace function clear_all_sections()
returns void language sql security definer set search_path = public as $$
  update section_seen set cnt = 0, updated_at = now() where user_id = auth.uid() and cnt > 0;
$$;
