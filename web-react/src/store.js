// 화면 다시 그리기 신호. 본체는 '무엇이 바뀌었는지(topic)'만 알리고(bump),
// 화면(Live)은 그 신호를 받아 스스로 값을 계산해 다시 그림. 숨은 탭은 계산하지 않음.
import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

const ver = Object.create(null),
  subs = Object.create(null);
export function bump(topic) {
  ver[topic] = (ver[topic] || 0) + 1;
  const fns = subs[topic];
  if (!fns || !fns.size) return;
  // 본체 코드가 바로 뒤에 화면(DOM)을 읽는 곳이 있어 예전처럼 즉시 그림
  try {
    flushSync(() => fns.forEach(f => f()));
  } catch (_) {
    fns.forEach(f => f());
  }
}
export function useTopic(topic) {
  return useSyncExternalStore(
    cb => {
      (subs[topic] ||= new Set()).add(cb);
      return () => subs[topic].delete(cb);
    },
    () => ver[topic] || 0,
  );
}
