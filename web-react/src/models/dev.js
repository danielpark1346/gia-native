// 화면 계산: dev — 본체(host)에서 옮겨 옴 (tools/extract_model.mjs).
// 바깥 상태·도우미는 deps(D)로 받음: D.이름 은 본체의 지금 값을 그대로 읽음.
/* eslint-disable */
export function createDev(deps) {
  const D = deps;   // 바깥 이름: D.이름 (getter라 늘 지금 값)
  function devModel() {
      return ({
        key: 'dev',
        god: D.isGod(),
        chon: D.S.dev?.chon,
        side: D.S.dev?.side || 'B',
        sideRow: !!(D.S.dev && !D.isGod() && D.S.dev.chon !== 0),
        dev: !!D.S.dev,
        opts: [0, 1, 2, 99].map(c => ({ c, n: D.CHON[c].n, who: D.CHON[c].who }))
      });
  }
  return { devModel };
}
