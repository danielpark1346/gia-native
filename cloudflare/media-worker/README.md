# gia-media (Cloudflare Worker + R2)

- 주소: https://gia-media.gia-family.workers.dev (도메인 생기면 media.<도메인> 연결)
- R2 버킷: `gia-media` (APAC)
- 연결(bindings): `MEDIA` = R2 버킷, `SUPABASE_FN` = Supabase 함수 주소(일반 값), `SIGN_KEY`·`ADMIN_KEY` = 비밀값
- 비밀값은 Supabase `private.app_secrets`(media_sign_key / media_admin_key)와 같아야 함 — 코드·git에 안 둠
- 저장소 전환: `update private.app_secrets set value = 'r2'|'supabase' where name = 'media_mode'` (30초 안에 반영, 앱 업데이트 필요 없음)
  - 주의: r2로 바꾼 뒤 새로 올린 파일은 R2에만 있음 → supabase로 되돌리면 그 파일은 안 보임
- 배포: Cloudflare API(PUT /accounts/{id}/workers/scripts/gia-media, multipart: metadata + index.js)
