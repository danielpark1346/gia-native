# 브라우저 테스트

`npm run test:e2e` (또는 `e2e/run.sh chat sync`처럼 일부만)

- 옛 앱(`fixtures/orig.html`, v351)과 지금 앱(`app/`)을 같은 가짜 서버 데이터로 띄워 화면·서버 호출을 비교한 결과를,
  기준 결과(`expected/`)와 견줘 달라진 곳만 보여 줌. 29묶음, 약 25분.
- 화면을 일부러 바꿨으면: 결과를 직접 확인한 뒤 `e2e/run.sh --update 이름` 으로 그 묶음 기준만 갱신.
- 필요: python3 + playwright, `/usr/bin/google-chrome`. 테스트는 `/tmp/rtest`, 포트 8766·8771을 씀.
- 날짜·시각·썸네일 확인 타이밍처럼 실행마다 달라지는 값은 비교에서 뺌(`run.sh`의 NOISE, norm).
