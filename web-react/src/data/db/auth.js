/* 서버 요청 모음: 로그인
   본체 코드(host)는 서버를 직접 부르지 않고 여기 이름 붙은 함수만 씀 → 어떤 요청이 있는지 한곳에서 보임.
   (extract_db.js로 처음 만듦 — 이제 직접 고쳐도 됨) */
export function createAuth(sb) {
  return {
    // 로그인
    auth: {
      getSession: () => sb().auth.getSession(),
      signInWithOtp: (a0) => sb().auth.signInWithOtp(a0),
      verifyOtp: (a0) => sb().auth.verifyOtp(a0),
      signOut: () => sb().auth.signOut(),
    },
  };
}
