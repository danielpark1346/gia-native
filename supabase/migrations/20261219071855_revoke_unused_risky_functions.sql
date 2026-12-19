-- 앱이 안 쓰는 함수 13개를 앱·외부에서 못 부르게 잠금 (함수·데이터는 그대로, 서버 내부는 계속 사용 가능)
-- 위험 4개: request_phone_code(인증번호를 요청자에게 노출), verify_phone_code(남의 번호를 인증됨으로),
--           my_all_messages(대화방 권한 무시), family_by_code(초대코드로 가족정보 노출)
revoke execute on function public.request_phone_code(text), public.verify_phone_code(text, text),
  public.my_all_messages(integer), public.family_by_code(text),
  public.reclaim_by_phone(), public.push_feed_check(), public.clear_all_sections(), public.clear_section(uuid, text),
  public.my_all_reads(), public.my_badge(), public.my_sections(uuid), public.my_sections_all(), public.reset_badge()
from public, anon, authenticated;
