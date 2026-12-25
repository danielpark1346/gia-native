#!/bin/bash
# 지아 앱 내보내기 준비 (한 번에): 빌드 → 시험 → 배포 폴더·네이티브 www에 복사 → OTA 묶음
# 사용: ./release.sh gia-v358     (실서버 배포·푸시는 따로)
set -euo pipefail
VER="${1:?버전을 주세요: ./release.sh gia-v358}"
[[ "$VER" =~ ^gia-v[0-9]+$ ]] || { echo "버전 형식: gia-v숫자"; exit 1; }
cd "$(dirname "$0")"
APP=app; DEPLOY=/home/claude/deploy; NATIVE=/home/claude/gia-native/www; ALBUM=/home/claude/jia-album

echo "1) 단위 시험"; node --test test/*.test.mjs > /tmp/unit.out 2>&1 || { tail -30 /tmp/unit.out; echo "단위 시험 실패 — 중단"; exit 1; }
grep -E "^# (pass|fail)" /tmp/unit.out
echo "1-2) 코드 규칙 검사"; ./node_modules/.bin/eslint src > /tmp/lint.out 2>&1 || { cat /tmp/lint.out; echo "코드 규칙 위반 — 중단"; exit 1; }

echo "2) 화면(React) 빌드 — 시작 파일 + 공통 + 화면별 묶음"
./node_modules/.bin/vite build > /tmp/vite.out 2>&1 || { cat /tmp/vite.out; exit 1; }
rm -rf "$APP/react/chunks"; mkdir -p "$APP/react"; cp dist/gia-react.js "$APP/react/"; cp -r dist/chunks "$APP/react/chunks"
ls dist/chunks | grep -q '^core-' || { echo "공통 묶음(core)이 없음 — 중단"; exit 1; }

echo "3) 본체(host.js) 빌드"; node build-host.mjs "$VER"

echo "4) 버전 표시 맞추기 (index.html·서비스워커)"
sed -i -E "s/gia-v[0-9]+/$VER/g" "$APP/index.html"
SHELL_LIST=$(cd "$APP" && { printf "'./'\n'./index.html'\n'./react/gia-react.js?v=$VER'\n'./host.js?v=$VER'\n"; ls host/*.js | sed "s#^#'./#; s#\$#?v=$VER'#"; ls react/chunks/*.js | sed "s#^#'./#; s#\$#'#"; ls vendor/*.js | sed "s#^#'./#; s#\$#'#"; printf "'./manifest.json'\n'./icons/gia-192.png'\n'./icons/gia-512.png'\n"; } | paste -sd, -)
sed -e "s/__VER__/$VER/" -e "s#__SHELL__#[$SHELL_LIST]#" "$APP/sw.template.js" > "$APP/sw.js"
cp "$APP/sw.js" /tmp/sw_check.js && node --check /tmp/sw_check.js
grep -q "react/gia-react.js?v=$VER" "$APP/index.html" && grep -q "host.js?v=$VER" "$APP/index.html" || { echo "index.html 버전 불일치 — 중단"; exit 1; }

echo "4-2) 핵심 흐름 검사 (로그인·사진 올리기·수유 기록·저장 거절·오프라인)"; timeout 150 python3 e2e/core.py > /tmp/core.out 2>&1 || { cat /tmp/core.out; echo "핵심 흐름 실패 — 중단"; exit 1; }
tail -1 /tmp/core.out

echo "5) 배포 폴더·네이티브 www·원본 폴더에 복사 (옛 화면 묶음은 지움)"
for d in "$DEPLOY" "$NATIVE" "$ALBUM"; do
  cp "$APP/index.html" "$APP/host.js" "$APP/sw.js" "$d/"
  rm -rf "$d/host"; mkdir -p "$d/host"; cp "$APP/host/"*.js "$d/host/"   # 탭별 본체 파일
  mkdir -p "$d/react" "$d/vendor"; if [ "$d" = "$DEPLOY" ]; then mkdir -p "$d/react/chunks"; find "$d/react/chunks" -type f -mtime +14 -delete; else rm -rf "$d/react/chunks"; fi   # 웹에는 옛 화면 묶음을 2주 남겨 둠: 열어 둔 창이 새 버전 배포 뒤에도 안 깨지게
  cp "$APP/react/gia-react.js" "$d/react/"; mkdir -p "$d/react/chunks"; cp "$APP/react/chunks/"* "$d/react/chunks/"; cp "$APP/vendor/"* "$d/vendor/"
done
cp site/terms.html site/privacy.html site/join.html site/account-deletion.html "$DEPLOY/"   # 약관·처리방침은 site/ 가 원본. 앱 안의 약관 창도 같은 글을 씀(src/Legal.jsx)
cp "$APP/host.js.map" "$DEPLOY/"; cp "$APP/host/"*.map "$DEPLOY/host/"   # 웹 디버깅용(OTA 묶음엔 안 넣음)

echo "5-2) 서버 감시 함수"; node monitor/build.mjs

echo "6) OTA 묶음"; bash /home/claude/make_ota.sh "$VER"
unzip -l "$DEPLOY/ota/$VER.zip" | grep -c "react/chunks/" | xargs -I{} echo "   묶음 안 화면 파일: {}개"
