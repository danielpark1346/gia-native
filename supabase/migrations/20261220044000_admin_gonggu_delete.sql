-- 운영 대시보드: 공구·쿠팡 상품 삭제 (관리자 계정만). 노출·클릭 기록은 그대로 남음
create or replace function public.admin_gonggu_delete(p_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not admin_ok() then raise exception 'forbidden'; end if;
  delete from gonggu where id = p_id;
  get diagnostics n = row_count;
  return n > 0;
end $$;
revoke all on function public.admin_gonggu_delete(uuid) from public, anon;
grant execute on function public.admin_gonggu_delete(uuid) to authenticated;
