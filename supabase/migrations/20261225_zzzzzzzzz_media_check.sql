-- 사진·영상 파일이 저장소에 있는지 대조한 결과 (한 번 쓰고 막아 둠)
-- DB 서버에서 파일을 부르면 Range를 줘도 파일 전체가 메모리로 들어와 2026-12-25 12:49~12:55(KST)에 서버가 불안정했음 → 대조는 Worker(R2)에서 할 것
create table if not exists private.media_check (
  path text primary key, src text not null, family_id uuid, req_id bigint, status int, asked_at timestamptz, checked_at timestamptz);
alter table private.media_check enable row level security;
revoke all on private.media_check from public, anon, authenticated;
create or replace function private.media_check_ask(p_n int default 0) returns int language plpgsql set search_path to '' as $function$
begin raise exception '막아 둠: DB 서버로 사진 파일을 받으면 서버가 느려짐. 대조는 Worker(R2)에서 할 것'; end $function$;
