/* 서버 요청 모음: 오늘(아기의 하루)·수유·성장
   본체 코드(host)는 서버를 직접 부르지 않고 여기 이름 붙은 함수만 씀 → 어떤 요청이 있는지 한곳에서 보임.
   (extract_db.js로 처음 만듦 — 이제 직접 고쳐도 됨) */
export function createToday(sb) {
  return {
    // 표 baby_growth
    babyGrowth: {
      select: () => sb().from('baby_growth').select('*').order('measured_on', { ascending: false }).order('created_at', { ascending: false }).limit(60),
      updateById: (a0, a1) => sb().from('baby_growth').update(a0).eq('id', a1),
      insert: (a0) => sb().from('baby_growth').insert(a0),
      deleteById: (a0) => sb().from('baby_growth').delete().eq('id', a0),
    },
    // 표 baby_logs
    babyLogs: {
      selectByKindIn: (a0) => sb().from('baby_logs').select('*').in('kind', a0).order('started_at', { ascending: false }).limit(40),
      insert: (a0) => sb().from('baby_logs').insert(a0),
      selectByStartedAtGteStartedAtLt: (a0, a1) => sb().from('baby_logs').select('*').gte('started_at', a0).lt('started_at', a1).order('started_at'),
      selectByStartedAtGteStartedAtLt2: (a0, a1) => sb().from('baby_logs').select('started_at').gte('started_at', a0).lt('started_at', a1),
      selectByStartedAtGteStartedAtLt3: (a0, a1) => sb().from('baby_logs').select('*').gte('started_at', a0).lt('started_at', a1).order('started_at', { ascending: true }),
      updateById: (a0, a1) => sb().from('baby_logs').update(a0).eq('id', a1),
      deleteById: (a0) => sb().from('baby_logs').delete().eq('id', a0),
      selectByKindInStartedAtGteStartedAtLt: (a0, a1, a2) => sb().from('baby_logs').select('*').in('kind', a0).gte('started_at', a1).lt('started_at', a2).order('started_at', { ascending: false }),
    },
    // 서버 함수(rpc)
    rpc: {
      logSmsSend: (a0) => sb().rpc('log_sms_send', a0),
      updateBaby: (a0) => sb().rpc('update_baby', a0),
      addBaby: (a0) => sb().rpc('add_baby', a0),
      deleteBaby: (a0) => sb().rpc('delete_baby', a0),
    },
  };
}
