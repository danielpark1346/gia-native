/* 채팅 데이터 계층 (대규모 기준: 커서 동기화 + 방별 키셋 페이지)
   - 처음: 방마다 최근 PAGE개만 (서버 함수 msgs_bootstrap)
   - 다시 열 때: 마지막 동기화 이후 바뀐 메시지·지워진 id만 (msgs_sync) → 보통 몇 개짜리 작은 응답
   - 방에서 위로: 그 방의 더 오래된 메시지를 id 기준으로 n개씩 (개수와 상관없이 빠름)
   바깥 의존(서버 연결·상태·화면 갱신)은 전부 createChatSync(deps)로 받음 → 따로 시험 가능 (test/chatSync.test.mjs)

   상태(st)에 쓰는 칸: allMsgs(오름차순), msgCursor(서버 시각), roomMore{방: 더 있음?}, _olderBusy */
export const PAGE = 50;
const roomOf = m => m.room || 'family';

export function mergeMsgs(base, add) {
  const mp = new Map();
  (base || []).forEach(m => mp.set(m.id, m));
  (add || []).forEach(m => mp.set(m.id, m));
  return [...mp.values()].sort((a, b) => a.id - b.id);
}
export function sameEdit(a, b) {
  return (a ? Date.parse(a) : 0) === (b ? Date.parse(b) : 0);
}

// 읽음 표: 방 → { uid: 마지막으로 읽은 id }
export function readsIndex(rows) {
  const r = {};
  (rows || []).forEach(x => {
    (r[x.room] ||= {})[x.user_id] = x.last_read_id;
  });
  return r;
}
// 반응 표: 메시지 id → [반응들]
export function reactionsIndex(rows) {
  const r = {};
  (rows || []).forEach(x => (r[x.message_id] ||= []).push(x));
  return r;
}

/** deps: { sb: () => supabase, st: 상태객체, onOlder(list): 이전 메시지 받은 뒤(서명·방 다시 고르기), onProbed(room, more), toast(msg) } */
export function createChatSync(deps) {
  const { st } = deps,
    sb = () => deps.sb();

  async function bootstrap() {
    const { data, error } = await sb().rpc('msgs_bootstrap', { p_n: PAGE });
    if (error) throw error;
    const n = (data && data.n) || PAGE,
      cnt = {},
      msgs = (data && data.msgs) || [];
    msgs.forEach(m => {
      const r = roomOf(m);
      cnt[r] = (cnt[r] || 0) + 1;
    });
    const more = {};
    Object.keys(cnt).forEach(r => {
      more[r] = cnt[r] >= n;
    });
    return { msgs, cursor: data.now, more };
  }
  const applyBootstrap = b => {
    st.allMsgs = b.msgs;
    st.msgCursor = b.cursor;
    st.roomMore = b.more;
  };

  // v354 이전에 저장된 대화(커서 없음)를 한 번만 옛 방식(최근 1000개 목록 비교)으로 맞춘 뒤 커서로 갈아탐
  async function legacyOnce() {
    const { data: idx, error } = await sb().from('messages').select('id,edited_at').order('id', { ascending: false }).limit(1000);
    if (error || !idx) return false;
    const have = new Map(st.allMsgs.map(m => [m.id, m])),
      srv = new Set(idx.map(r => r.id));
    const lo = idx.length < 1000 ? -Infinity : idx[idx.length - 1].id;
    const need = idx
      .filter(r => {
        const m = have.get(r.id);
        return !m || !sameEdit(m.edited_at, r.edited_at);
      })
      .map(r => r.id);
    const fresh = [];
    for (let i = 0; i < need.length; i += 150) {
      const r = await sb()
        .from('messages')
        .select('*')
        .in('id', need.slice(i, i + 150));
      if (r.error) throw r.error;
      fresh.push(...(r.data || []));
    }
    st.allMsgs = mergeMsgs(
      st.allMsgs.filter(m => m.id < lo || srv.has(m.id)),
      fresh,
    );
    if (idx.length < 1000)
      st.allMsgs.forEach(m => {
        st.roomMore[roomOf(m)] = false;
      }); // 전부 받은 상태 → 위로 더 받을 것 없음
    return true;
  }

  async function sync() {
    if (!st.allMsgs.length) {
      applyBootstrap(await bootstrap());
      return;
    }
    if (!st.msgCursor && !(await legacyOnce())) return;
    const { data, error } = await sb().rpc('msgs_sync', { p_since: st.msgCursor || '1970-01-01T00:00:00Z' });
    if (error || !data) return; // 오프라인 등: 폰에 저장된 대화 그대로
    if (data.truncated) {
      applyBootstrap(await bootstrap());
      return;
    } // 오래 안 열어서 바뀐 게 너무 많음 → 처음처럼
    const del = new Set(data.deleted || []);
    st.allMsgs = mergeMsgs(del.size ? st.allMsgs.filter(m => !del.has(m.id)) : st.allMsgs, data.msgs || []);
    st.msgCursor = data.now;
  }

  // 방에서 위로: 그 방의 더 오래된 메시지 n개. untilId를 주면 그 id까지(답장 원본 찾기, 최대 500개)
  async function fetchOlder(room, n, untilId) {
    if (st._olderBusy) return 0;
    st._olderBusy = true;
    try {
      const oldest = (st.allMsgs.find(m => roomOf(m) === room) || {}).id;
      let q = sb().from('messages').select('*').eq('room', room).order('id', { ascending: false });
      if (oldest) q = q.lt('id', oldest);
      q = untilId ? q.gte('id', untilId).limit(500) : q.limit(n);
      const { data, error } = await q;
      if (error) throw error;
      const got = data || [];
      if (!untilId && got.length < n) st.roomMore[room] = false;
      if (got.length) {
        st.allMsgs = mergeMsgs(st.allMsgs, got);
        await Promise.resolve(deps.onOlder && deps.onOlder(got)).catch(() => {});
      }
      return got.length;
    } catch (e) {
      deps.toast && deps.toast('이전 메시지를 불러오지 못했어요');
      return 0;
    } finally {
      st._olderBusy = false;
    }
  }

  const mayHaveOlder = room => !!room && st.roomMore[room] !== false;
  // 이 방에 서버 쪽 이전 메시지가 있는지 모를 때(옛 버전 저장분·새로 생긴 방): id 하나만 한 번 물어봄
  const probed = new Set();
  function probeOlder(room) {
    if (!room || st.roomMore[room] !== undefined || probed.has(room) || !deps.sb()) return;
    probed.add(room);
    try {
      const oldest = (st.allMsgs.find(m => roomOf(m) === room) || {}).id;
      let q = sb().from('messages').select('id').eq('room', room);
      if (oldest) q = q.lt('id', oldest);
      Promise.resolve(q.limit(1))
        .then(r => {
          if (!r || r.error) return;
          st.roomMore[room] = !!(r.data && r.data.length);
          deps.onProbed && deps.onProbed(room, st.roomMore[room]);
        })
        .catch(() => {});
    } catch (_) {}
  }

  return { bootstrap, sync, legacyOnce, fetchOlder, mayHaveOlder, probeOlder };
}
