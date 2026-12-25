/* 서버 감시의 판단 부분 (네트워크·저장 없이 시험할 수 있게 따로 둠) */
export const NAMES = { db: '데이터 서버', login: '로그인', photo: '사진 서버', site: '앱 주소', push: '알림 보내기' };
export const SLOW = 3000;
const mins = ms => { const m = Math.max(1, Math.round(ms / 60000)); return m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}`; };
// 한 번 재 본 결과 → 'ok' | 'slow' | 'down'
export const grade = r => (!r.ok ? 'down' : r.ms > SLOW ? 'slow' : 'ok');
// 최대 세 번 재 본 것 중 두 번 이상 나쁘면 진짜 문제로 봄 (한 번 튄 것은 넘어감)
export function verdict(l) {
  const bad = l.filter(x => x !== 'ok'); if (bad.length < 2) return 'ok';
  return bad.filter(x => x === 'down').length >= 2 || !l.includes('ok') && bad.includes('down') ? 'down' : 'slow';
}
// 지난 상태 + 이번 결과 → 새 상태와 보낼 알림
export function decide(st, res, now) {
  const s = { first: st ? st.first : now, bad: { ...((st && st.bad) || {}) }, week: st ? st.week : null }, out = [];
  if (!st) out.push({ title: 'Gia 서버 감시를 시작했어요', body: '5분마다 확인하고, 느리거나 멈추면 여기로 알려드려요.', pr: 3, tag: 'white_check_mark' });
  const fresh = [], again = [], back = [];
  for (const k of Object.keys(res)) {
    const v = res[k], b = s.bad[k];
    if (v !== 'ok') {
      if (!b) { s.bad[k] = { at: now, told: now, v, good: 0 }; fresh.push(k); }
      else { b.good = 0; if (v === 'down' && b.v === 'slow') { b.v = v; b.told = now; fresh.push(k); } else if (now - b.told >= 3600e3) { b.told = now; b.v = v; again.push(k); } }
    } else if (b) { b.good++; if (b.good >= 2) { back.push([k, now - b.at]); delete s.bad[k]; } }   // 두 번 이어서 괜찮아야 '돌아옴' (됐다 안 됐다 할 때 알림이 쏟아지지 않게)
  }
  const line = k => `• ${NAMES[k]}: ${k === 'push' ? '10분 넘게 밀려 있어요' : s.bad[k].v === 'down' ? '대답이 없어요' : '많이 느려요'}`;
  if (fresh.length) { const down = fresh.some(k => s.bad[k].v === 'down' && k !== 'push');
    out.push({ title: down ? '🚨 Gia 서버가 멈췄어요' : '⚠️ Gia 서버가 이상해요', body: fresh.map(line).join('\n') + '\n\n몇 분 안에 안 돌아오면 Claude에게 "서버 봐줘"라고 해 주세요.', pr: down ? 5 : 4, tag: '' }); }
  if (again.length) out.push({ title: '⏳ 아직 문제가 있어요', body: again.map(k => line(k) + ` (${mins(now - s.bad[k].at)}째)`).join('\n'), pr: 4, tag: '' });
  if (back.length) out.push({ title: '✅ 다시 정상이에요', body: back.map(([k, ms]) => `• ${NAMES[k]}: ${mins(ms)} 동안 문제가 있었어요`).join('\n'), pr: 3, tag: '' });
  // 월요일 아침 9시쯤 한 번: 감시가 살아 있다는 확인 (소리 없이)
  const k = new Date(now + 9 * 3600e3), day = k.toISOString().slice(0, 10);
  if (st && k.getUTCDay() === 1 && k.getUTCHours() === 9 && s.week !== day) { s.week = day; if (!Object.keys(s.bad).length && !out.length) out.push({ title: '감시가 잘 돌고 있어요', body: '지금 Gia 서버는 모두 정상이에요.', pr: 2, tag: 'white_check_mark' }); }
  return { state: s, out };
}
