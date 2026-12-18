import { createContext, useContext } from 'react';
// 기존 앱의 동작 함수(좋아요·댓글 열기·메뉴 등)를 React 부품에 넘겨주는 통로
const noop = () => {};
export const ActionsCtx = createContext(new Proxy({}, { get: () => noop }));
export const useActions = () => useContext(ActionsCtx);
