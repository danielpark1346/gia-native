-- 가족·친척으로 들어간 집의 아기 기록 알림: 처음엔 꺼짐(내 아기 기록 알림은 그대로 notify_log)
-- save_push_sub 도 p_prefs.logk 를 받아 notify_log_kin 에 저장하도록 바꿈 (실제 함수는 서버의 migration 'notify_log_kin' 참고)
alter table public.push_subscriptions add column if not exists notify_log_kin boolean not null default false;
