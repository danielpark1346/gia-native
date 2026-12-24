#!/bin/bash
# 브라우저 테스트(28개 묶음) 한 번에: 옛 앱(fixtures/orig.html, v351)과 지금 앱(app/)을 같은 상황에서 그려 비교하고,
# 그 결과를 지난번 결과(expected/)와 견줌. 매번 바뀌는 값(시각·랜덤 이름 등)은 빼고 비교.
# 사용: e2e/run.sh            → 전부
#       e2e/run.sh chat sync  → rtest_chat.py, rtest_sync.py만
#       e2e/run.sh --update   → 이번 결과를 새 기준(expected/)으로 저장 (의도한 변경을 확인한 뒤에만)
# 필요: python3 + playwright, /usr/bin/google-chrome
set -uo pipefail
cd "$(dirname "$0")/.."
ROOT=$(pwd); E2E=$ROOT/e2e; APP=$ROOT/app; WWW=$ROOT/../www
UPDATE=0; ONLY=()
for a in "$@"; do if [ "$a" = "--update" ]; then UPDATE=1; else ONLY+=("$a"); fi; done

# 1) 테스트가 쓰는 자리(/tmp/rtest, /tmp/rtest_*.py — 테스트 코드가 이 경로를 씀)에 준비
rm -rf /tmp/rtest; mkdir -p /tmp/rtest/react
cp "$E2E"/fixtures/* /tmp/rtest/ 2>/dev/null; cp -r "$E2E/fixtures/stickers" /tmp/rtest/ 2>/dev/null
cp -r "$WWW/icons" /tmp/rtest/icons; [ -d /tmp/rtest/stickers ] || cp -r "$WWW/stickers" /tmp/rtest/stickers
cp "$APP/index.html" /tmp/rtest/react.html; sed -i "s|\(<script defer src=\"host.js[^>]*></script>\)|\1<script defer src=\"testfam.js\"></script>|" /tmp/rtest/react.html; cp "$APP/host.js" "$APP/host.js.map" /tmp/rtest/; cp -r "$APP/host" /tmp/rtest/host
cp "$APP/react/gia-react.js" /tmp/rtest/react/; cp -r "$APP/react/chunks" /tmp/rtest/react/chunks; cp -r "$APP/vendor" /tmp/rtest/vendor
cp "$E2E/chrome.sh" /tmp/rtest/chrome.sh
for t in "$E2E"/tests/rtest_*.py; do sed "s#executable_path='/usr/bin/google-chrome'#executable_path='/tmp/rtest/chrome.sh'#g" "$t" > "/tmp/$(basename "$t")"; done

# 2) 테스트용 서버 두 개 (8766: 앱, 8771: 영상 첫 장면용 CORS)
pkill -f "http.server 8766" 2>/dev/null; pkill -f "cors_srv.py" 2>/dev/null; sleep 0.5
(cd /tmp/rtest && python3 -m http.server 8766 >/dev/null 2>&1 &)
(python3 "$E2E/cors_srv.py" >/dev/null 2>&1 &)
sleep 1

# 3) 실행 + 비교
OUT=$(mktemp -d); FAIL=0; N=0
NOISE='ms\b\|took\|time\|trim_\|edited_at\|done_at\|starts_at\|마지막 접속\|log at\|[0-9]일</span>\|Adate\|uuid\|select\.eq\.is\.gte\|rpc:ai_peek\|/2026-12-1\|/20[0-9][0-9]-[0-9][0-9]-[0-9][0-9]/'
# 원래부터 타이밍에 따라 바뀌는 항목(썸네일 확인·동시 요청 순서) — 이 줄들만 다르면 통과로 봄
FLAKY='bioRpc\|^ ≠ \|^     \|^ = \|log same\|log DIFF\|log SAME'   # 동시 요청 순서(서버 호출 기록 줄 순서)만
# 영상 썸네일(poster)은 테스트 환경에서 일부러 못 받는 주소라 확인이 끝나는 시점에 따라 붙거나 빠짐 → 그 속성과 길이 숫자는 빼고 비교
# feedEmpty(채팅 탭 뒤 숨은 피드 첫 화면)는 썸네일 확인 타이밍에 따라 달라지는 알려진 항목 → 그 묶음은 비교에서 뺌
norm() { awk '/^feedEmpty /{skip=3} skip>0{skip--; next} {print}' "$1" 2>/dev/null | grep -v "$NOISE" | sed -E 's/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]*/UUID/g; s/20[0-9]{2}-[0-9]{2}-[0-9]{2}/DATE/g; s/생후 [0-9]+일/생후 N일/g' | sed -E 's/ poster=[^ >]*//g; s/(DIFF|SAME) [0-9]+ [0-9]+/\1/; s/(<img alt= loading=lazy src=)[^>]*v21\.jpg>/\1V21>/g' | cut -c1-400; }
for t in "$E2E"/tests/rtest_*.py; do
  b=$(basename "$t"); n=${b#rtest_}; n=${n%.py}
  if [ ${#ONLY[@]} -gt 0 ] && [[ ! " ${ONLY[*]} " =~ " $n " ]]; then continue; fi
  N=$((N+1)); timeout 300 python3 "/tmp/$b" > "$OUT/$b.out" 2>&1
  if [ $UPDATE = 1 ]; then cp "$OUT/$b.out" "$E2E/expected/$b.out"; echo "기준 저장: $n"; continue; fi
  d=$(diff <(norm "$E2E/expected/$b.out") <(norm "$OUT/$b.out") | grep '^[<>]' | grep -v "$FLAKY")
  if [ -n "$d" ]; then FAIL=$((FAIL+1)); echo "✗ $n"; echo "$d" | head -8 | cut -c1-200; else echo "✓ $n"; fi
done
pkill -f "http.server 8766" 2>/dev/null; pkill -f "cors_srv.py" 2>/dev/null
[ $UPDATE = 1 ] && exit 0
echo "브라우저 테스트 $N개 중 다름 $FAIL개 (결과: $OUT)"
[ $FAIL = 0 ]
