-- 이유식(solid) 기록 종류 추가 (2026-12-21, 서울 서버에 직접 실행함)
alter table public.baby_logs drop constraint baby_logs_kind_check;
alter table public.baby_logs add constraint baby_logs_kind_check
  check (kind = any (array['breast','formula','pumped','pump','solid','diaper','sleep','bath','temp','med','note']));
