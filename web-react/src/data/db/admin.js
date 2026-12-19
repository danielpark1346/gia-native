/* 서버 요청 모음: 운영
   본체 코드(host)는 서버를 직접 부르지 않고 여기 이름 붙은 함수만 씀 → 어떤 요청이 있는지 한곳에서 보임.
   (extract_db.js로 처음 만듦 — 이제 직접 고쳐도 됨) */
export function createAdmin(sb) {
  return {
    // 서버 함수(rpc)
    rpc: {
      setGod: (a0) => sb().rpc('set_god', a0),
      setGod2: () => sb().rpc('set_god', { p_on: true }),
      sendBroadcast: (a0) => sb().rpc('send_broadcast', a0),
    },
  };
}
