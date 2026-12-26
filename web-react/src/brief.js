// 나모의 아침 브리핑: 비서처럼 말 한마디 + 오늘 챙길 것 하나. 나머지는 '자세히 보기'로 접어 둠
const hm = n => {
  const h = Math.floor(n / 60),
    m = Math.round(n % 60);
  return h ? (m ? `${h}시간 ${m}분` : `${h}시간`) : `${m}분`;
};
const LONG = 660; // 11시간이 넘는 잠은 끄는 것을 잊은 기록일 수 있어서 말하지 않음
const okSleep = n => (n && n.sleep_max > 0 && n.sleep_max <= LONG ? n.sleep_max : 0);
/** 밤사이를 한 문장으로. prev: 어제 브리핑의 같은 아기 기록 */
export function nightSay(c, prev, many) {
  const n = (c && c.night) || {},
    who = many ? `${c.name}: ` : '';
  if (c && c.dday != null)
    return (
      who + (c.dday > 0 ? `만날 날까지 ${c.dday}일 남았어요.` : c.dday === 0 ? '오늘이 출산 예정일이에요.' : `예정일에서 ${-c.dday}일 지났어요.`)
    );
  const s = okSleep(n),
    p = okSleep(prev && prev.night),
    f = n.feeds || 0;
  if (!f && !s) return many ? '' : '밤사이 남긴 기록은 없어요.';
  const a = f && s ? `밤새 ${f}번 먹고, 제일 길게 ${hm(s)} 잤어요.` : f ? `밤새 ${f}번 먹었어요.` : `밤새 제일 길게 ${hm(s)} 잤어요.`;
  return who + a + (p && s - p >= 30 ? ` 어제보다 ${hm(s - p)} 더 길게 잤네요!` : ''); // 줄어든 날은 굳이 말하지 않음
}
/** 오늘 챙길 것 하나: 접종·검진 > 신청 기한 2주 안 > 새 혜택 > 새 청약 공고 */
export function briefPick({ vax, due, gov, home }) {
  if (vax && vax.length)
    return {
      k: 'vax',
      i: Math.max(
        0,
        vax.findIndex(v => !v.done),
      ),
    };
  if (due && due.left != null && due.left >= 0 && due.left <= 14) return { k: 'due', i: 0 };
  if (gov && gov.length) return { k: 'gov', i: 0 };
  if (home && home.length) return { k: 'home', i: 0 };
  return null;
}
/** 접어 둔 것이 무엇인지 단추에 미리 알려줌 */
export function briefMore({ vax, gov, home, tips, due }, pick) {
  const less = k => (pick && pick.k === k ? 1 : 0),
    n = (l, k) => (l ? l.length : 0) - less(k);
  return [
    n(vax, 'vax') > 0 ? `접종·검진 ${n(vax, 'vax')}개` : '',
    n(gov, 'gov') + (tips ? tips.length : 0) > 0 ? `혜택 ${n(gov, 'gov') + (tips ? tips.length : 0)}개` : '',
    n(home, 'home') > 0 ? `청약 ${n(home, 'home')}개` : '',
    due && !less('due') ? '신청 기한' : '',
  ].filter(Boolean);
}
