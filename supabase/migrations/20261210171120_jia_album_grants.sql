-- 로그인한(익명 포함) 사용자에게 테이블 사용 권한. 실제 접근 범위는 RLS 정책이 제한.
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.invites, public.members, public.posts, public.post_photos, public.post_likes,
  public.post_comments, public.baby_logs, public.messages
to authenticated;
grant usage, select on all sequences in schema public to authenticated;
-- 비밀번호·시도 기록은 직접 접근 불가 (함수로만)
revoke all on public.family_settings, public.join_attempts from anon, authenticated;
-- 로그인 안 한 사용자는 아무 테이블도 못 봄
revoke all on all tables in schema public from anon;
