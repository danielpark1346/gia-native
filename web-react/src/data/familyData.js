/* 가족 데이터 계층: 회원 목록(계정→전화번호 지도), 가족 정보, 아기 목록, 차단 목록
   로그인/탈퇴로 계정(uid)이 바뀌어도 같은 사람으로 보이게 '전화번호' 기준으로 묶는 규칙이 여기 있음
   deps: { db, st: 상태(members·me·phoneOf·memByPhone·fam·babies·allBabies·babyId·blocked), sign(paths): 사진 링크 서명 } */

// 회원 줄들 → { members: uid→회원, phoneOf: uid→전화, memByPhone: 전화→대표 회원(별명 있는 쪽 우선) }
export function indexMembers(rows, uidPhoneRows) {
  const members = Object.fromEntries((rows || []).map(m => [m.user_id, m])),
    phoneOf = {},
    memByPhone = {};
  (rows || []).forEach(m => {
    if (m.phone) {
      phoneOf[m.user_id] = m.phone;
      const cur = memByPhone[m.phone];
      if (!cur || (!cur.nickname && m.nickname)) memByPhone[m.phone] = m;
    }
  });
  (uidPhoneRows || []).forEach(r => {
    if (r.phone) phoneOf[r.user_id] = r.phone;
  }); // 과거·고아 uid까지
  return { members, phoneOf, memByPhone };
}
// 저장해 둔 아기가 목록에 있으면 그 아기, 없으면 첫 아기
export const pickBaby = (babies, saved) => (babies.find(b => b.id === saved) ? saved : babies[0] && babies[0].id) || null;

export function createFamilyData({ db, st, sign }) {
  async function loadMembers() {
    const { data } = await db.members.select();
    const ix = indexMembers(data, []); // 먼저 회원 목록부터 반영 (다른 코드가 바로 쓸 수 있게)
    st.members = ix.members;
    st.phoneOf = ix.phoneOf;
    st.memByPhone = ix.memByPhone;
    const mine = st.members[st.me.user_id];
    if (mine) st.me = { ...st.me, ...mine };
    try {
      const { data: map } = await db.rpc.uidPhoneMap();
      (map || []).forEach(r => {
        if (r.phone) st.phoneOf[r.user_id] = r.phone;
      });
    } catch (_) {}
    await sign((data || []).map(m => m.avatar_path).filter(Boolean));
  }
  async function loadFamily() {
    const { data } = await db.rpc.getFamily();
    if (data) st.fam = data;
    try {
      if (st.fam && st.fam.baby_photo) await sign([st.fam.baby_photo]);
    } catch (_) {}
  }
  async function loadBlocks() {
    try {
      const { data } = await db.rpc.myBlocks();
      st.blocked = new Set((data || []).map(x => (typeof x === 'string' ? x : x.my_blocks || x)));
    } catch (_) {
      st.blocked = new Set();
    }
  }
  async function loadBabies(saved) {
    const { data } = await db.rpc.getBabies();
    st.babies = Array.isArray(data) ? data : [];
    try {
      const ps = st.babies.map(b => b.baby_photo).filter(Boolean);
      if (ps.length) await sign(ps);
    } catch (_) {}
    st.babyId = pickBaby(st.babies, saved);
  }
  async function loadAllBabies() {
    // 내가 속한 모든 가족의 아기 (전환 메뉴용)
    try {
      const { data } = await db.rpc.myBabies();
      st.allBabies = Array.isArray(data) ? data : [];
      const ps = st.allBabies.map(b => b.baby_photo).filter(Boolean);
      if (ps.length) await sign(ps);
    } catch (_) {
      st.allBabies = [];
    }
  }
  return { loadMembers, loadFamily, loadBlocks, loadBabies, loadAllBabies };
}
