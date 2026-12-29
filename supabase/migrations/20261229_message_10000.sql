-- 톡 한 개 길이 1,000자 → 10,000자 (긴 편지가 잘리지 않게)
begin;
alter table public.messages drop constraint messages_body_check;
alter table public.messages add constraint messages_body_check
  check (char_length(body) <= 10000 and (kind <> 'text' or char_length(body) >= 1));
commit;
