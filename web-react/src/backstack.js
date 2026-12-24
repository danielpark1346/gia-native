import { useEffect, useRef } from 'react';

// 뒤로가기로 닫을 화면 목록. 열려 있는 동안만 등록되고, 뒤로가기는 우선순위가 가장 높은 것(같으면 나중에 연 것)부터 닫음
// 우선순위: 사진 뷰어 100 > 편집기 글자 입력 90 > 댓글 시트 80 > 스토리 뷰어 70 > 사진·영상 편집기 60 > 바텀시트 50
export const BACK = { viewer: 100, pedInput: 90, comments: 80, story: 70, editor: 60, modal: 50 };
const stack = [];
let seq = 0;

export function useBack(active, pri, fn) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!active) return;
    const it = { pri, seq: ++seq, run: () => ref.current() };
    stack.push(it);
    return () => {
      const i = stack.indexOf(it);
      if (i >= 0) stack.splice(i, 1);
    };
  }, [active, pri]);
}

// 열린 화면 하나를 닫았으면 true
export function runBack() {
  if (!stack.length) return false;
  const top = stack.reduce((a, b) => (b.pri > a.pri || (b.pri === a.pri && b.seq > a.seq) ? b : a));
  try {
    top.run();
  } catch (e) {
    console.warn('back', e);
  }
  return true;
}
export const backDepth = () => stack.length;
