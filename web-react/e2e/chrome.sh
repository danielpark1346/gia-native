#!/bin/bash
# 테스트용 크롬: 테스트 데이터의 가짜 사진 주소(https://x/...)는 프록시를 거치지 않고 바로 거절되게 → 결과가 타이밍에 안 흔들림
exec /usr/bin/google-chrome --proxy-bypass-list="x" --host-resolver-rules="MAP x 127.0.0.1:9" "$@"
