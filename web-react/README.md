# Gia 앱 코드 안내

## 어디에 무엇이 있나
- `src/*.jsx` — 화면(React). 무엇을 보여줄지는 본체가 셈해서 넘기고, 여기서는 그리기만 함
- `src/host/` — 본체(데이터·서버·상태). 번호 순서로 이어 붙여 한 파일이 됨: 순서 `ORDER.json`, 탭별로 나중에 받는 파일 `TABS.json`
- `src/data/db/` — 서버 요청. 새 요청은 꼭 여기에 이름을 붙여 추가 (`DB.<표>.<이름>`)
- `src/voice/`, `src/voicelog.js` — "분유 120 먹었어" 알아듣기 (words → when → signs → what → voicelog)
- `src/book*.js` — 앨범·달력 PDF · `src/brain.js`, `src/namo.js` — 나모의 말뜻 가르기
- `../supabase/functions` — 서버 함수 · `../supabase/migrations` — 표 바꾼 기록

## 지켜야 할 것
- 탭 파일(TABS.json)의 변수는 다른 탭에서 못 씀(함수는 됨). 어기면 빌드가 멈춤
- 정규식 뒤돌아보기 `(?<=` 금지 — 예전 아이폰에서 앱이 안 켜짐
- 서버 오류는 `01b-watch.js`가 알아서 `client_errors`에 남김. 전화번호·이름·글 내용은 남기지 않음
- 사용자가 누른 일이 실패하면 반드시 화면에 알리기 (`catch`에서 조용히 넘기지 않기)
- 실서버의 삭제 SQL은 운영자가 직접 실행

## 자주 쓰는 명령
| 명령 | 하는 일 |
|---|---|
| `npm test` | 단위 시험 |
| `npm run lint` | 코드 규칙 검사 (없는 이름·안 쓰는 코드 등) |
| `npm run format` | 줄 정리 |
| `npm run test:core` | 로그인·사진 올리기·수유 기록·저장 거절·오프라인을 실제 브라우저로 |
| `npm run test:e2e` | 화면별 비교 47묶음 (오래 걸림) |
| `./release.sh gia-v숫자` | 위의 시험·검사·핵심 흐름을 모두 통과해야 내보낼 파일을 만듦 |
