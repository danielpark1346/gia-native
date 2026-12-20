# gia-media (Cloudflare Worker + R2)

- 주소: https://gia-media.gia-family.workers.dev (도메인 생기면 media.<도메인> 연결)
- R2 버킷: `gia-media` (APAC)
- 연결(bindings): `MEDIA` = R2 버킷, `SUPABASE_FN` = Supabase 함수 주소(일반 값), `SIGN_KEY`·`ADMIN_KEY` = 비밀값
- 비밀값은 Supabase `private.app_secrets`(media_sign_key / media_admin_key)와 같아야 함 — 코드·git에 안 둠
- 저장소 전환: `update private.app_secrets set value = 'r2'|'supabase' where name = 'media_mode'` (30초 안에 반영, 앱 업데이트 필요 없음)
  - 주의: r2로 바꾼 뒤 새로 올린 파일은 R2에만 있음 → supabase로 되돌리면 그 파일은 안 보임
- 배포: Cloudflare API(PUT /accounts/{id}/workers/scripts/gia-media, multipart: metadata + index.js)

## CDN 캐시 (Workers Cache, 2026-12-20)
- 앞단(default export)은 매번 서명 확인, 캐시 안 함. 통과하면 `ctx.exports.Media.fetch()` 로 안쪽 호출.
- 안쪽(`export class Media`)은 경로 기준으로 1년 캐시(`public, max-age=31536000, immutable`), `Cache-Tag` = sha1(path).
- 배포 metadata: `exports: { default: {type:'worker', cache:{enabled:false}}, Media: {type:'worker', cache:{enabled:true}} }`, `cache: {enabled:false, cross_version_cache:true}`.
- 폰에는 `private` 로 바꿔서 줌. 응답 헤더 `X-Media-Cache: HIT|MISS` 로 확인.
- Range(영상 건너뛰기)는 캐시가 전체 파일에서 잘라서 줌(206). `/admin/delete` 는 R2 삭제 + 캐시 purge(tag). purge 는 반드시 캐시를 가진 Media 안에서 불러야 함(앞단에서 부르면 효과 없음) → `ctx.exports.Media.purge(paths)`. 2026-12-20 실제 삭제 시험 통과.
