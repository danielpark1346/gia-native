#!/usr/bin/env bash
# 배포된 웹앱(= Netlify에 올리는 것과 동일한 파일)을 www/ 로 복사한다.
# 사용법: WEB_SRC=/path/to/deploy bash scripts/sync-web.sh
set -e
HERE="$(cd "$(dirname "$0")/.." && pwd)"
SRC="${WEB_SRC:-$HERE/web}"
DEST="$HERE/www"

if [ ! -f "$SRC/index.html" ]; then
  echo "❌ $SRC/index.html 가 없어요. WEB_SRC 로 웹앱 폴더(index.html 있는 곳)를 지정하세요."
  echo "   예: WEB_SRC=~/gia-album bash scripts/sync-web.sh"
  exit 1
fi

rm -rf "$DEST"
mkdir -p "$DEST"
# 웹앱 파일 전부 복사 (node_modules 제외)
rsync -a --exclude node_modules --exclude '.git' "$SRC/" "$DEST/" 2>/dev/null || cp -R "$SRC/." "$DEST/"
echo "✅ 웹앱을 www/ 로 복사했어요: $DEST"
echo "   다음: npx cap sync"
