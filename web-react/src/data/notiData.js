/* 알림함 데이터 계층: 안 읽은 알림 목록, 탭별 점(섹션별 개수), 읽음 처리(먼저 화면 → 서버)
   deps: { db, st: 상태(me·notis·unseen·extra), famId(): 지금 보는 가족, onChange(): 점·배지·종 다시 그리기 } */
// 지금 가족의 탭별 안 읽은 수 + 전체 개수(앱 아이콘 배지용)
export function countUnseen(notis, famId) {
  const u = {};
  (notis || []).forEach(n => {
    if (n.family_id === famId) u[n.section] = (u[n.section] || 0) + 1;
  });
  return { unseen: u, extra: (notis || []).length };
}
export function createNotiData({ db, st, famId, onChange }) {
  const recompute = () => {
    const c = countUnseen(st.notis, famId());
    st.unseen = c.unseen;
    st.extra = c.extra;
    onChange();
  };
  async function refresh() {
    try {
      if (!st.me) return;
      const { data } = await db.rpc.myNotis();
      st.notis = Array.isArray(data) ? data : [];
      recompute();
    } catch (_) {}
  }
  async function readOne(id) {
    try {
      if (id == null) return;
      st.notis = (st.notis || []).filter(n => n.id !== id);
      recompute();
      try {
        await db.rpc.readNoti({ p_id: id });
      } catch (_) {}
    } catch (_) {}
  }
  async function readAll() {
    try {
      if (!st.me) return;
      st.notis = [];
      recompute();
      try {
        await db.rpc.readAllNotis();
      } catch (_) {}
    } catch (_) {}
  }
  // 한 탭(섹션)을 열면 그 탭 알림만 읽음 — 실제로 지운 게 있을 때만 서버에 알림
  async function readSection(section) {
    try {
      if (!st.me || !section) return;
      const f = famId() || st.me.family_id,
        before = (st.notis || []).length;
      st.notis = (st.notis || []).filter(n => !(n.family_id === f && n.section === section));
      recompute();
      if (st.notis.length !== before) {
        try {
          await db.rpc.readNotisSection({ p_family: f, p_section: section });
        } catch (_) {}
      }
    } catch (_) {}
  }
  return { recompute, refresh, readOne, readAll, readSection };
}
