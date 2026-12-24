/* 서버 요청 모음: 캘린더·건강 기록
   본체 코드(host)는 서버를 직접 부르지 않고 여기 이름 붙은 함수만 씀 → 어떤 요청이 있는지 한곳에서 보임.
   (extract_db.js로 처음 만듦 — 이제 직접 고쳐도 됨) */
export function createCalendar(sb) {
  return {
    // 표 baby_events
    babyEvents: {
      updateById: (a0, a1) => sb().from('baby_events').update(a0).eq('id', a1),
      deleteById: a0 => sb().from('baby_events').delete().eq('id', a0),
      select: () => sb().from('baby_events').select('*').order('starts_at'),
      insert: a0 => sb().from('baby_events').insert(a0),
    },
    // 표 health_records
    healthRecords: {
      select: () =>
        sb()
          .from('health_records')
          .select('*')
          .order('record_date', { ascending: false, nullsFirst: false })
          .order('created_at', { ascending: false }),
      updateById: (a0, a1) => sb().from('health_records').update(a0).eq('id', a1),
      insert: a0 => sb().from('health_records').insert(a0),
      selectByEventId: a0 => sb().from('health_records').select('*').eq('event_id', a0).order('created_at'),
    },
  };
}
