# DB 변경 기록 (migrations)

실서버 Supabase(`nisdhfbrswznycpozprl`)에 적용된 변경을 순서대로 그대로 내려받은 것.
파일 이름 = `적용시각_이름.sql`. 새 변경은 여기 파일을 먼저 만들고 같은 내용으로 적용한다.

- 공개 저장소라서 **가족 전화번호는 `<PHONE>`, 관리자 키는 `<ADMIN_KEY>`로 가려 두었음.**
  새 환경을 만들 때는 이 두 값을 채워 넣어야 그대로 돌아감.
- 비밀값(키·토큰)은 SQL에 직접 쓰지 말 것 → `private.app_secrets` 테이블이나 Edge Function 비밀값 사용.
- 다시 내려받기: SQL `select version,name,statements from supabase_migrations.schema_migrations order by version` 결과를 같은 규칙(파일 이름·가리기)으로 저장.
